import type { ApiError, ChatEvent, ChatRequest } from '../../shared/api';

export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

async function failure(response: Response): Promise<ApiFailure> {
  let body: Partial<ApiError> = {};
  try {
    body = (await response.json()) as Partial<ApiError>;
  } catch {
    // kein JSON
  }
  return new ApiFailure(body.error ?? `Fehler ${response.status}`, response.status, body.code ?? 'HTTP_ERROR');
}

/** JSON-Anfrage an die eigene API. Wirft ApiFailure mit deutscher Meldung. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: 'same-origin',
      signal: init.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiFailure(navigator.onLine ? 'Keine Verbindung zum Server' : 'Du bist offline', 0, 'NETWORK');
  }
  if (!response.ok) throw await failure(response);
  return (await response.json()) as T;
}

/**
 * Startet einen Chat und liefert die Ereignisse des SSE-Stroms.
 * Nutzt fetch statt EventSource, weil die Anfrage per POST mit JSON kommt.
 */
export async function* chatStream(request: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatEvent> {
  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      credentials: 'same-origin',
      signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') return;
    throw new ApiFailure(navigator.onLine ? 'Keine Verbindung zum Server' : 'Du bist offline', 0, 'NETWORK');
  }
  if (!response.ok || !response.body) throw await failure(response);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let boundary: number;
      while ((boundary = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = block
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        if (!data) continue;
        try {
          yield JSON.parse(data) as ChatEvent;
        } catch {
          // unvollständiger Block – ignorieren
        }
      }
    }
  } catch (error) {
    if ((error as Error).name === 'AbortError') return;
    throw new ApiFailure('Verbindung unterbrochen', 0, 'NETWORK');
  } finally {
    reader.releaseLock();
  }
}

/** Fehler aus der Oberfläche melden (für den Betreiberbereich), ohne selbst zu scheitern. */
export function reportError(message: string, detail?: string): void {
  void fetch('/api/me/errors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: message.slice(0, 500), detail: detail?.slice(0, 4000) }),
    credentials: 'same-origin',
    keepalive: true,
  }).catch(() => undefined);
}
