import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import type { ChatEvent } from '../../src/shared/api';
import { createApp } from '../../src/worker/app';
import { sha256 } from '../../src/worker/lib/crypto';
import type { AiRunner, Bindings, Deps } from '../../src/worker/types';

export const ORIGIN = 'https://app.test';

export type TestEnv = Bindings;

export function testEnv(overrides: Partial<Record<keyof Bindings, unknown>> = {}): TestEnv {
  return { ...(env as unknown as Bindings), ...overrides } as TestEnv;
}

/** Leert alle Tabellen, damit jeder Test bei null anfängt. */
export async function resetDb(): Promise<void> {
  const tables = [
    'feedback',
    'examples',
    'messages',
    'conversations',
    'memories',
    'usage_daily',
    'budget_daily',
    'app_state',
    'rate_limits',
    'model_versions',
    'sessions',
    'auth_challenges',
    'passkeys',
    'invites',
    'error_log',
    'users',
  ];
  await env.DB.batch(tables.map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
}

/** Legt eine Person mit Session direkt in D1 an und liefert den Cookie-Header. */
export async function seedUser(name: string, role: 'owner' | 'member' = 'member', extra: { dailyLimit?: number } = {}) {
  const id = crypto.randomUUID();
  const token = `tok-${crypto.randomUUID()}`;
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, name, role, daily_message_limit, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, name, role, extra.dailyLimit ?? null, now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(
      await sha256(token),
      id,
      now,
      now,
      now + 86_400_000,
    ),
  ]);
  return { id, cookie: `__Host-pa_session=${token}` };
}

/** OpenAI-kompatibler SSE-Strom, wie ihn vLLM/llama.cpp liefern. */
export function openAiStream(parts: string[], usage = { prompt_tokens: 12, completion_tokens: 5 }): ReadableStream<Uint8Array> {
  const lines = [
    ...parts.map((text) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`),
    `data: ${JSON.stringify({ choices: [], usage })}\n\n`,
    'data: [DONE]\n\n',
  ];
  return new Response(lines.join('')).body!;
}

/** Workers-AI-Strom im klassischen Format mit `response`. */
export function workersAiStream(parts: string[]): ReadableStream<Uint8Array> {
  const lines = [...parts.map((text) => `data: ${JSON.stringify({ response: text })}\n\n`), 'data: [DONE]\n\n'];
  return new Response(lines.join('')).body!;
}

export interface Harness {
  request(path: string, init?: RequestInit & { cookie?: string; json?: unknown }, envOverride?: TestEnv): Promise<Response>;
  studentCalls: Request[];
  teacherCalls: { model: string; input: Record<string, unknown> }[];
}

export function harness(options: { student?: (req: Request) => Response | Promise<Response>; teacher?: (input: Record<string, unknown>) => unknown; env?: TestEnv; now?: () => number } = {}): Harness {
  const studentCalls: Request[] = [];
  const teacherCalls: { model: string; input: Record<string, unknown> }[] = [];
  const ai: AiRunner = {
    async run(model, input) {
      teacherCalls.push({ model, input });
      if (options.teacher) return options.teacher(input);
      return workersAiStream(['Lehrer ', 'antwortet.']);
    },
  };
  const deps: Partial<Deps> = {
    ai,
    fetch: async (input, init) => {
      const request = new Request(input as RequestInfo, init);
      studentCalls.push(request);
      if (options.student) return options.student(request);
      return new Response(openAiStream(['Hallo', ' von ', 'unserem Modell.']), { headers: { 'Content-Type': 'text/event-stream' } });
    },
  };
  if (options.now) deps.now = options.now;
  const app = createApp(deps);
  return {
    studentCalls,
    teacherCalls,
    async request(path, init = {}, envOverride) {
      const headers = new Headers(init.headers);
      if (init.cookie) headers.set('Cookie', init.cookie);
      let body = init.body;
      if (init.json !== undefined) {
        headers.set('Content-Type', 'application/json');
        body = JSON.stringify(init.json);
      }
      const method = init.method ?? (body === undefined ? 'GET' : 'POST');
      if (method !== 'GET' && !headers.has('Origin')) headers.set('Origin', ORIGIN);
      const ctx = createExecutionContext();
      const response = await app.request(`${ORIGIN}${path}`, { ...init, method, headers, body }, envOverride ?? options.env ?? testEnv(), ctx);
      // Streams vollständig lesen, bevor auf Hintergrundarbeit gewartet wird.
      if (response.headers.get('Content-Type')?.includes('text/event-stream')) {
        const text = await response.text();
        await waitOnExecutionContext(ctx);
        return new Response(text, { status: response.status, headers: response.headers });
      }
      await waitOnExecutionContext(ctx);
      return response;
    },
  };
}

export function parseEvents(text: string): ChatEvent[] {
  return text
    .split('\n\n')
    .map((block) =>
      block
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n'),
    )
    .filter(Boolean)
    .map((data) => JSON.parse(data) as ChatEvent);
}

export function cookieFrom(response: Response, name = '__Host-pa_session'): string | null {
  const all = response.headers.getSetCookie?.() ?? [response.headers.get('Set-Cookie') ?? ''];
  for (const header of all) {
    const match = header.match(new RegExp(`${name.replace(/[-]/g, '\\-')}=([^;]*)`));
    if (match && match[1]) return `${name}=${match[1]}`;
  }
  return null;
}
