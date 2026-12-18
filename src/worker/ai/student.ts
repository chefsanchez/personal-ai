import type { BridgeStatus, StudentBridge } from '../bridge/student-bridge';
import type { Bindings, Deps } from '../types';
import { ModelError, parseChunk, sseData, type ChatTurn, type ModelEvent } from './stream';

/** Erste Antwort darf wegen Kaltstart dauern; danach muss der Strom fließen. */
const FIRST_BYTE_TIMEOUT_MS = 150_000;
const IDLE_STREAM_TIMEOUT_MS = 60_000;
const TOTAL_TIMEOUT_MS = 6 * 60_000;

/** Platzhalter-Adresse für Anfragen über die Brücke zum eigenen Server. */
const BRIDGE_BASE = 'https://bridge.internal';

export type StudentHosting = 'self' | 'modal';

/** Standard ist Modal; "self" schaltet auf den eigenen Rechner bzw. Server um. */
export function studentHosting(env: Bindings): StudentHosting {
  return env.STUDENT_HOSTING === 'self' ? 'self' : 'modal';
}

export interface StudentTarget {
  /** 'primary' = Hauptweg (Modal oder eigener Server), 'reserve' = RunPod Serverless. */
  provider: 'primary' | 'reserve';
  /** Basis-URL des OpenAI-kompatiblen Dienstes, null = nicht eingerichtet oder nicht verbunden. */
  base: string | null;
  /** Schlüssel, der nur an genau diesen Dienst geht. */
  key: string | null;
  /** 'http' = feste Adresse (Modal, RunPod oder STUDENT_URL), 'bridge' = Verbindung vom eigenen Rechner. */
  transport: 'http' | 'bridge';
  /** LoRA-Adapter der aktiven Version oder das Basismodell. */
  model: string;
  label: string;
}

/** Erlaubt nur HTTPS (lokal zum Entwickeln auch http://localhost). */
export function normalizeStudentUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    // Wer die Adresse mit „/v1“ am Ende einträgt (so zeigt sie z. B. RunPod an), meint dasselbe.
    return url.origin + url.pathname.replace(/\/+$/, '').replace(/\/v1$/, '');
  } catch {
    return null;
  }
}

export function bridgeStub(env: Bindings): DurableObjectStub<StudentBridge> | null {
  const namespace = env.BRIDGE as unknown as DurableObjectNamespace<StudentBridge> | undefined;
  return namespace ? namespace.get(namespace.idFromName('default')) : null;
}

export async function bridgeStatus(env: Bindings): Promise<BridgeStatus> {
  const stub = bridgeStub(env);
  if (!stub) return { connected: false, backend: null, models: [], connectedAt: null };
  try {
    return await stub.status();
  } catch {
    return { connected: false, backend: null, models: [], connectedAt: null };
  }
}

/**
 * Adresse des Schülers: feste Adresse (STUDENT_URL, z. B. Modal oder eigener Tunnel)
 * oder – beim eigenen Server ohne feste Adresse – die Brücke, sofern der Rechner verbunden ist.
 */
async function resolveBase(env: Bindings): Promise<{ base: string | null; transport: 'http' | 'bridge' }> {
  if (!env.STUDENT_KEY) return { base: null, transport: 'http' };
  const fixed = normalizeStudentUrl(env.STUDENT_URL);
  if (fixed) return { base: fixed, transport: 'http' };
  if (studentHosting(env) === 'self') {
    const status = await bridgeStatus(env);
    return { base: status.connected ? BRIDGE_BASE : null, transport: 'bridge' };
  }
  return { base: null, transport: 'http' };
}

/** Aktive Version aus D1 oder das Basismodell, dazu die Adresse. */
export async function activeStudent(db: D1Database, env: Bindings): Promise<StudentTarget> {
  const [{ base, transport }, row] = await Promise.all([
    resolveBase(env),
    db
      .prepare("SELECT label, adapter FROM model_versions WHERE status = 'active' LIMIT 1")
      .first<{ label: string; adapter: string | null }>(),
  ]);
  const model = row?.adapter || env.STUDENT_BASE_MODEL || 'qwen3.6-27b';
  return {
    provider: 'primary',
    base,
    key: env.STUDENT_KEY ?? null,
    transport,
    model,
    label: row ? `Unser Modell ${row.label}` : 'Unser Modell',
  };
}

/**
 * Reserve auf RunPod Serverless (vLLM-Worker, OpenAI-kompatibel). Läuft mit dem Basismodell,
 * bis eigene Versionen auch dort liegen. Eingerichtet, sobald Adresse und Schlüssel gesetzt sind.
 */
export function reserveStudent(env: Bindings): StudentTarget {
  const base = normalizeStudentUrl(env.RESERVE_URL);
  const key = env.RESERVE_KEY && env.RESERVE_KEY.length >= 16 ? env.RESERVE_KEY : null;
  return {
    provider: 'reserve',
    base: base && key ? base : null,
    key,
    transport: 'http',
    model: env.RESERVE_MODEL || env.STUDENT_BASE_MODEL || 'qwen3.6-27b',
    label: env.RESERVE_LABEL || 'Unser Modell · Reserve',
  };
}

/** HTTP-Zugriff auf den Schüler: direkt oder über das Brücken-Objekt. */
function studentFetch(env: Bindings, deps: Deps, target: StudentTarget): typeof fetch {
  if (target.transport === 'http') return deps.fetch;
  const stub = bridgeStub(env);
  return (input, init) => {
    if (!stub) return Promise.resolve(new Response('Brücke fehlt', { status: 503 }));
    const request = new Request(input as RequestInfo, init);
    // Signale lassen sich nicht an Durable Objects weiterreichen; Abbruch läuft über den Strom.
    return stub.fetch(new Request(request.url, { method: request.method, headers: request.headers, body: request.body }));
  };
}

/** Streamt eine Antwort des Schülers (OpenAI-kompatibel: vLLM, llama.cpp, Ollama). */
export async function* streamStudent(
  env: Bindings,
  deps: Deps,
  target: StudentTarget,
  messages: ChatTurn[],
  signal: AbortSignal,
  maxTokens = 2048,
): AsyncGenerator<ModelEvent> {
  if (!target.base || !target.key) throw new ModelError('Unser Modell ist noch nicht eingerichtet', 'UNCONFIGURED');

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  let timer = setTimeout(abort, FIRST_BYTE_TIMEOUT_MS);
  const total = setTimeout(abort, TOTAL_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await studentFetch(env, deps, target)(`${target.base}/v1/chat/completions`, {
        method: 'POST',
        // Nie Weiterleitungen folgen: der Schlüssel darf nur an den eigenen Dienst gehen.
        redirect: 'manual',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${target.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: target.model,
          messages,
          stream: true,
          stream_options: { include_usage: true },
          max_tokens: maxTokens,
          temperature: 0.6,
          top_p: 0.95,
          chat_template_kwargs: { enable_thinking: false },
        }),
      });
    } catch {
      throw new ModelError('Unser Modell ist nicht erreichbar', controller.signal.aborted ? 'TIMEOUT' : 'UPSTREAM');
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new ModelError(`Unser Modell antwortet nicht (HTTP ${response.status})`, 'UPSTREAM');
    }
    clearTimeout(timer);
    timer = setTimeout(abort, IDLE_STREAM_TIMEOUT_MS);
    try {
      for await (const data of sseData(response.body, controller.signal)) {
        clearTimeout(timer);
        timer = setTimeout(abort, IDLE_STREAM_TIMEOUT_MS);
        yield* parseChunk(data);
      }
    } catch (error) {
      if (error instanceof ModelError) throw error;
      throw new ModelError('Verbindung zu unserem Modell abgebrochen', controller.signal.aborted ? 'TIMEOUT' : 'UPSTREAM');
    }
  } finally {
    clearTimeout(timer);
    clearTimeout(total);
    signal.removeEventListener('abort', abort);
  }
}

/** Weckt den Schüler auf Modal (Container startet) bzw. prüft eine feste Adresse. Nie für die Reserve. */
export async function pingStudent(env: Bindings, deps: Deps, target: StudentTarget): Promise<boolean> {
  if (!target.base || !target.key || target.provider !== 'primary') return false;
  if (target.transport === 'bridge') return true;
  try {
    const response = await deps.fetch(`${target.base}/v1/models`, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(studentHosting(env) === 'modal' ? FIRST_BYTE_TIMEOUT_MS : 10_000),
      headers: { Authorization: `Bearer ${target.key}` },
    });
    await response.body?.cancel();
    return response.ok;
  } catch {
    return false;
  }
}
