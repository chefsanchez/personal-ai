import { DurableObject } from 'cloudflare:workers';

/**
 * Brücke zum eigenen Server.
 *
 * Der Rechner mit Grafikkarte startet `server/connector.mjs`. Das Programm baut von
 * sich aus eine WebSocket-Verbindung hierher auf (funktioniert hinter jedem Router,
 * ohne Tunnel, ohne Domain, ohne offenen Port). Dieses Durable Object nimmt
 * OpenAI-kompatible Anfragen des Workers an, schickt sie über die Verbindung an den
 * Rechner und streamt die Antwort zurück. Im Leerlauf schläft das Objekt
 * (WebSocket-Hibernation), Pings beantwortet Cloudflare automatisch.
 *
 * Protokoll (JSON-Textnachrichten):
 *   Worker → Rechner:  {t:'req', id, path, body} · {t:'cancel', id}
 *   Rechner → Worker:  {t:'hello', backend, models} · {t:'head', id, status}
 *                      {t:'chunk', id, data} · {t:'end', id} · {t:'err', id, message}
 */

export const BRIDGE_PROTOCOL = 'pa-bridge.v1';
const HEAD_TIMEOUT_MS = 150_000;
const ALLOWED_PATHS = new Set(['/v1/chat/completions']);

interface ConnectorInfo {
  backend: string;
  models: string[];
  connectedAt: number;
  hello: boolean;
}

interface Pending {
  socket: WebSocket;
  controller: ReadableStreamDefaultController<Uint8Array> | null;
  resolveHead: (status: number) => void;
  rejectHead: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface BridgeStatus {
  connected: boolean;
  backend: string | null;
  models: string[];
  connectedAt: number | null;
}

const encoder = new TextEncoder();

export class StudentBridge extends DurableObject<Env> {
  private pending = new Map<string, Pending>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Pings des Rechners beantwortet die Plattform, ohne das Objekt aufzuwecken.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private connector(): WebSocket | null {
    const sockets = this.ctx.getWebSockets('connector');
    for (let i = sockets.length - 1; i >= 0; i--) {
      const socket = sockets[i];
      if (socket && socket.readyState === WebSocket.OPEN) return socket;
    }
    return null;
  }

  async status(): Promise<BridgeStatus> {
    const socket = this.connector();
    const info = socket ? (socket.deserializeAttachment() as ConnectorInfo | null) : null;
    return {
      connected: Boolean(socket && info?.hello),
      backend: info?.backend ?? null,
      models: info?.models ?? [],
      connectedAt: info?.connectedAt ?? null,
    };
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/connect') return this.accept(request);
    if (url.pathname === '/v1/models' && request.method === 'GET') {
      const status = await this.status();
      if (!status.connected) return new Response('Eigener Server ist nicht verbunden', { status: 503 });
      return Response.json({ object: 'list', data: status.models.map((id) => ({ id, object: 'model' })) });
    }
    if (ALLOWED_PATHS.has(url.pathname) && request.method === 'POST') return this.forward(url.pathname, await request.text());
    return new Response('Nicht gefunden', { status: 404 });
  }

  private accept(request: Request): Response {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
    // Nur eine Verbindung gleichzeitig: Die neueste ersetzt ältere.
    for (const old of this.ctx.getWebSockets('connector')) {
      try {
        old.close(4000, 'Durch neue Verbindung ersetzt');
      } catch {
        // schon geschlossen
      }
    }
    const pair = new WebSocketPair();
    const server = pair[1];
    this.ctx.acceptWebSocket(server, ['connector']);
    const info: ConnectorInfo = { backend: 'unbekannt', models: [], connectedAt: Date.now(), hello: false };
    server.serializeAttachment(info);
    return new Response(null, { status: 101, webSocket: pair[0], headers: { 'Sec-WebSocket-Protocol': BRIDGE_PROTOCOL } });
  }

  private async forward(path: string, body: string): Promise<Response> {
    const socket = this.connector();
    const info = socket ? (socket.deserializeAttachment() as ConnectorInfo | null) : null;
    if (!socket || !info?.hello) return new Response('Eigener Server ist nicht verbunden', { status: 503 });

    const id = crypto.randomUUID();
    let resolveHead!: (status: number) => void;
    let rejectHead!: (error: Error) => void;
    const head = new Promise<number>((resolve, reject) => {
      resolveHead = resolve;
      rejectHead = reject;
    });
    const entry: Pending = {
      socket,
      controller: null,
      resolveHead,
      rejectHead,
      timer: setTimeout(() => this.fail(id, 'Eigener Server antwortet nicht'), HEAD_TIMEOUT_MS),
    };
    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        entry.controller = controller;
      },
      cancel: () => {
        this.drop(id);
        this.send({ t: 'cancel', id }, socket);
      },
    });
    this.pending.set(id, entry);
    if (!this.send({ t: 'req', id, path, body }, socket)) {
      this.drop(id);
      return new Response('Eigener Server ist nicht verbunden', { status: 503 });
    }
    let status: number;
    try {
      status = await head;
    } catch (error) {
      return new Response(error instanceof Error ? error.message : 'Fehler', { status: 502 });
    }
    return new Response(stream, { status, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
  }

  private send(message: Record<string, unknown>, socket: WebSocket): boolean {
    try {
      socket.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }

  private drop(id: string): Pending | undefined {
    const entry = this.pending.get(id);
    if (entry) {
      clearTimeout(entry.timer);
      this.pending.delete(id);
    }
    return entry;
  }

  private fail(id: string, message: string): void {
    const entry = this.drop(id);
    if (!entry) return;
    entry.rejectHead(new Error(message));
    try {
      entry.controller?.error(new Error(message));
    } catch {
      // Strom schon geschlossen
    }
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > 1_000_000) return;
    let message: { t?: unknown; id?: unknown; status?: unknown; data?: unknown; message?: unknown; backend?: unknown; models?: unknown };
    try {
      message = JSON.parse(raw) as typeof message;
    } catch {
      return;
    }
    if (message.t === 'hello') {
      const models = Array.isArray(message.models) ? message.models.filter((m): m is string => typeof m === 'string').slice(0, 50) : [];
      const backend = typeof message.backend === 'string' ? message.backend.slice(0, 40) : 'unbekannt';
      const info = (ws.deserializeAttachment() as ConnectorInfo | null) ?? { connectedAt: Date.now() };
      ws.serializeAttachment({ ...info, backend, models, hello: true } satisfies ConnectorInfo);
      return;
    }
    if (typeof message.id !== 'string') return;
    const entry = this.pending.get(message.id);
    if (!entry) return;
    switch (message.t) {
      case 'head': {
        clearTimeout(entry.timer);
        // Während des Streams darf es höchstens 60 s still sein.
        entry.timer = setTimeout(() => this.fail(message.id as string, 'Eigener Server antwortet nicht mehr'), 60_000);
        entry.resolveHead(typeof message.status === 'number' ? message.status : 502);
        break;
      }
      case 'chunk': {
        if (typeof message.data !== 'string') break;
        clearTimeout(entry.timer);
        entry.timer = setTimeout(() => this.fail(message.id as string, 'Eigener Server antwortet nicht mehr'), 60_000);
        try {
          entry.controller?.enqueue(encoder.encode(message.data));
        } catch {
          this.drop(message.id);
        }
        break;
      }
      case 'end': {
        this.drop(message.id);
        try {
          entry.controller?.close();
        } catch {
          // schon geschlossen
        }
        break;
      }
      case 'err': {
        this.fail(message.id, typeof message.message === 'string' ? message.message.slice(0, 300) : 'Fehler auf dem eigenen Server');
        break;
      }
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    // Offene Anfragen dieser Verbindung abbrechen, damit der Lehrer übernehmen kann.
    for (const [id, entry] of [...this.pending]) {
      if (entry.socket === ws) this.fail(id, 'Verbindung zum eigenen Server getrennt');
    }
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}
