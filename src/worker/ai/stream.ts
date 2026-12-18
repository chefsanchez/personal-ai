/** Einheitliche Ereignisse, egal ob Schüler (vLLM) oder Lehrer (Workers AI) antwortet. */
export type ModelEvent = { type: 'delta'; text: string } | { type: 'usage'; tokensIn: number; tokensOut: number };

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export class ModelError extends Error {
  constructor(
    message: string,
    readonly code: 'UNCONFIGURED' | 'UPSTREAM' | 'TIMEOUT' | 'BAD_RESPONSE',
  ) {
    super(message);
  }
}

/** Liest einen Server-Sent-Events-Strom und liefert die `data:`-Inhalte. */
export async function* sseData(body: ReadableStream<Uint8Array>, signal?: AbortSignal): AsyncGenerator<string> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  const onAbort = () => void reader.cancel().catch(() => undefined);
  signal?.addEventListener('abort', onAbort, { once: true });
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let boundary: number;
      while ((boundary = buffer.search(/\r?\n\r?\n/)) !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + (buffer[boundary] === '\r' ? 4 : 2));
        const data = block
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).replace(/^ /, ''))
          .join('\n');
        if (data) yield data;
      }
    }
    const rest = buffer
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (rest) yield rest;
  } finally {
    signal?.removeEventListener('abort', onAbort);
    reader.releaseLock();
  }
}

interface ChunkShape {
  response?: unknown;
  choices?: { delta?: { content?: unknown }; text?: unknown }[];
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
}

/**
 * Übersetzt einen Datenblock in Ereignisse. Versteht das OpenAI-Format (vLLM, neuere
 * Workers-AI-Modelle) und das klassische Workers-AI-Format mit `response`.
 * Denk-Inhalte (`reasoning_content`) werden bewusst nicht angezeigt.
 */
export function* parseChunk(data: string): Generator<ModelEvent> {
  if (data === '[DONE]') return;
  let chunk: ChunkShape;
  try {
    chunk = JSON.parse(data) as ChunkShape;
  } catch {
    return;
  }
  const choice = chunk.choices?.[0];
  const text = typeof choice?.delta?.content === 'string' ? choice.delta.content : typeof choice?.text === 'string' ? choice.text : typeof chunk.response === 'string' ? chunk.response : '';
  if (text) yield { type: 'delta', text };
  const usage = chunk.usage;
  if (usage && typeof usage.prompt_tokens === 'number' && typeof usage.completion_tokens === 'number') {
    yield { type: 'usage', tokensIn: usage.prompt_tokens, tokensOut: usage.completion_tokens };
  }
}

/** Grobe Token-Schätzung, falls ein Modell keine Nutzung meldet (≈ 4 Zeichen pro Token). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
