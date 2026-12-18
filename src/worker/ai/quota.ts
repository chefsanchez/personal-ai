import type { Bindings, SessionUser } from '../types';
import { teacherNeurons } from './teacher';

export interface UsageToday {
  messages: number;
  teacherCalls: number;
}

export function messageLimit(env: Bindings, user: SessionUser): number {
  return user.dailyMessageLimit ?? (Number(env.DAILY_MESSAGE_LIMIT) || 200);
}

export function teacherCallLimit(env: Bindings): number {
  return Number(env.DAILY_TEACHER_LIMIT) || 20;
}

export function teacherNeuronLimit(env: Bindings): number {
  return Number(env.TEACHER_DAILY_NEURONS) || 8000;
}

export async function usageToday(db: D1Database, userId: string, day: string): Promise<UsageToday> {
  const row = await db
    .prepare('SELECT messages, teacher_calls FROM usage_daily WHERE user_id = ? AND day = ?')
    .bind(userId, day)
    .first<{ messages: number; teacher_calls: number }>();
  return { messages: row?.messages ?? 0, teacherCalls: row?.teacher_calls ?? 0 };
}

export async function teacherToday(db: D1Database, day: string): Promise<{ neurons: number; calls: number }> {
  const row = await db
    .prepare('SELECT teacher_neurons, teacher_calls FROM budget_daily WHERE day = ?')
    .bind(day)
    .first<{ teacher_neurons: number; teacher_calls: number }>();
  return { neurons: row?.teacher_neurons ?? 0, calls: row?.teacher_calls ?? 0 };
}

/** Darf diese Person heute noch den Lehrer nutzen, und reicht das gemeinsame Kontingent? */
export async function teacherAvailable(db: D1Database, env: Bindings, user: SessionUser, day: string): Promise<boolean> {
  const [mine, all] = await Promise.all([usageToday(db, user.id, day), teacherToday(db, day)]);
  return mine.teacherCalls < teacherCallLimit(env) && all.neurons < teacherNeuronLimit(env);
}

/** Zählt eine Nachricht vorab, damit parallele Anfragen das Limit nicht überholen. */
export async function reserveMessage(db: D1Database, env: Bindings, user: SessionUser, day: string): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO usage_daily (user_id, day, messages) VALUES (?, ?, 1)
       ON CONFLICT (user_id, day) DO UPDATE SET messages = messages + 1
       RETURNING messages`,
    )
    .bind(user.id, day)
    .first<{ messages: number }>();
  if ((row?.messages ?? 0) > messageLimit(env, user)) {
    await db.prepare('UPDATE usage_daily SET messages = messages - 1 WHERE user_id = ? AND day = ?').bind(user.id, day).run();
    return false;
  }
  return true;
}

export async function recordUsage(
  db: D1Database,
  env: Bindings,
  userId: string,
  day: string,
  usage: { teacher: boolean; tokensIn: number; tokensOut: number },
): Promise<void> {
  const statements = [
    db
      .prepare(
        `UPDATE usage_daily SET teacher_calls = teacher_calls + ?, tokens_in = tokens_in + ?, tokens_out = tokens_out + ?
         WHERE user_id = ? AND day = ?`,
      )
      .bind(usage.teacher ? 1 : 0, usage.tokensIn, usage.tokensOut, userId, day),
  ];
  if (usage.teacher) {
    statements.push(
      db
        .prepare(
          `INSERT INTO budget_daily (day, teacher_neurons, teacher_calls) VALUES (?, ?, 1)
           ON CONFLICT (day) DO UPDATE SET teacher_neurons = teacher_neurons + excluded.teacher_neurons, teacher_calls = teacher_calls + 1`,
        )
        .bind(day, teacherNeurons(env, usage.tokensIn, usage.tokensOut)),
    );
  }
  await db.batch(statements);
}
