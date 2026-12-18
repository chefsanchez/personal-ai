import type { AiRunner, Bindings, Deps } from '../types';
import { ModelError, parseChunk, sseData, type ChatTurn, type ModelEvent } from './stream';

export function teacherRunner(env: Bindings, deps: Deps): AiRunner | null {
  if (deps.ai) return deps.ai;
  return (env.AI as unknown as AiRunner | undefined) ?? null;
}

export function teacherLabel(env: Bindings): string {
  return env.TEACHER_LABEL || 'Lehrer';
}

/** Streamt eine Antwort des Lehrer-Modells über Workers AI. */
export async function* streamTeacher(
  env: Bindings,
  deps: Deps,
  messages: ChatTurn[],
  signal: AbortSignal,
  maxTokens = 2048,
): AsyncGenerator<ModelEvent> {
  const ai = teacherRunner(env, deps);
  if (!ai || !env.TEACHER_MODEL) throw new ModelError('Der Lehrer ist nicht eingerichtet', 'UNCONFIGURED');
  let result: unknown;
  try {
    result = await ai.run(env.TEACHER_MODEL, { messages, stream: true, max_tokens: maxTokens, temperature: 0.6 });
  } catch {
    throw new ModelError('Der Lehrer ist gerade nicht erreichbar', 'UPSTREAM');
  }
  if (!(result instanceof ReadableStream)) throw new ModelError('Unerwartete Antwort des Lehrers', 'BAD_RESPONSE');
  const stream = result as ReadableStream<Uint8Array>;
  try {
    for await (const data of sseData(stream, signal)) {
      if (signal.aborted) break;
      yield* parseChunk(data);
    }
  } catch (error) {
    if (error instanceof ModelError) throw error;
    throw new ModelError('Verbindung zum Lehrer abgebrochen', 'UPSTREAM');
  }
}

/** Geschätzte Neurons eines Lehrer-Aufrufs (für die Tagesgrenze im Free Plan). */
export function teacherNeurons(env: Bindings, tokensIn: number, tokensOut: number): number {
  const perIn = Number(env.TEACHER_NEURONS_PER_MTOK_IN) || 55_000;
  const perOut = Number(env.TEACHER_NEURONS_PER_MTOK_OUT) || 230_000;
  return (tokensIn * perIn + tokensOut * perOut) / 1_000_000;
}
