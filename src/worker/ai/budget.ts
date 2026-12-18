import { dayOf, monthStartOf } from '../lib/time';
import type { Bindings } from '../types';
import { studentHosting } from './student';

/**
 * Guthaben-Wächter für den Schüler auf Modal.
 *
 * Modal berechnet die Zeit, in der der Container läuft: Kaltstart, Anfragen und
 * die Leerlaufzeit bis zum Einschlafen. Der Worker schätzt diese Zeit vorsichtig
 * (eher zu hoch) und stoppt neue Schüler-Aufrufe ab BUDGET_STOP_RATIO des
 * Monatsguthabens. Dann übernimmt der Lehrer. Ohne Karte entstehen ohnehin keine Kosten.
 *
 * Läuft der Schüler auf einem eigenen Server (STUDENT_HOSTING = "self"), gibt es kein
 * Guthaben: Es wird nichts gebucht und nichts gesperrt, nur die Wachzeit verfolgt.
 */
export interface BudgetConfig {
  monthlyUsd: number;
  stopRatio: number;
  usdPerHour: number;
  idleSeconds: number;
  bootSeconds: number;
}

export function budgetConfig(env: Bindings): BudgetConfig {
  const num = (value: string | undefined, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  return {
    monthlyUsd: num(env.MODAL_MONTHLY_BUDGET_USD, 30),
    stopRatio: Math.min(1, num(env.BUDGET_STOP_RATIO, 0.9)),
    usdPerHour: num(env.STUDENT_GPU_USD_PER_HOUR, 1.99),
    idleSeconds: num(env.STUDENT_IDLE_SECONDS, 300),
    bootSeconds: num(env.STUDENT_BOOT_SECONDS, 60),
  };
}

export interface BudgetState {
  applies: boolean;
  usedUsd: number;
  limitUsd: number;
  stopUsd: number;
  ratio: number;
  studentBlocked: boolean;
}

export async function budgetState(db: D1Database, env: Bindings, now: number): Promise<BudgetState> {
  if (studentHosting(env) === 'self') {
    return { applies: false, usedUsd: 0, limitUsd: 0, stopUsd: 0, ratio: 0, studentBlocked: false };
  }
  const config = budgetConfig(env);
  const row = await db
    .prepare('SELECT COALESCE(SUM(gpu_seconds), 0) AS seconds FROM budget_daily WHERE day >= ?')
    .bind(monthStartOf(now))
    .first<{ seconds: number }>();
  const usedUsd = ((row?.seconds ?? 0) / 3600) * config.usdPerHour;
  const stopUsd = config.monthlyUsd * config.stopRatio;
  return {
    applies: true,
    usedUsd,
    limitUsd: config.monthlyUsd,
    stopUsd,
    ratio: config.monthlyUsd > 0 ? usedUsd / config.monthlyUsd : 1,
    studentBlocked: usedUsd >= stopUsd,
  };
}

const AWAKE_KEY = 'student_awake_until';

export async function studentAwakeUntil(db: D1Database): Promise<number> {
  const row = await db.prepare('SELECT value FROM app_state WHERE key = ?').bind(AWAKE_KEY).first<{ value: string }>();
  return Number(row?.value ?? 0) || 0;
}

/**
 * Bucht die geschätzte Laufzeit für eine Schüler-Aktivität von `start` bis `end`.
 * War der Schüler im Schlaf, kommt der Kaltstart dazu. Danach zählt nur die
 * Verlängerung der Wachzeit (Aktivität + Leerlauf), damit nichts doppelt zählt.
 */
export async function bookStudentActivity(
  db: D1Database,
  env: Bindings,
  start: number,
  end: number,
  { call }: { call: boolean },
): Promise<number> {
  const config = budgetConfig(env);
  const awakeUntil = await studentAwakeUntil(db);
  const newUntil = end + config.idleSeconds * 1000;
  let seconds = 0;
  if (studentHosting(env) === 'modal') {
    if (start > awakeUntil) seconds = config.bootSeconds + (newUntil - start) / 1000;
    else seconds = Math.max(0, newUntil - awakeUntil) / 1000;
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO app_state (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (key) DO UPDATE SET value = MAX(CAST(value AS INTEGER), CAST(excluded.value AS INTEGER)), updated_at = excluded.updated_at`,
      )
      .bind(AWAKE_KEY, String(Math.max(awakeUntil, newUntil)), end),
    db
      .prepare(
        `INSERT INTO budget_daily (day, gpu_seconds, student_calls) VALUES (?, ?, ?)
         ON CONFLICT (day) DO UPDATE SET gpu_seconds = gpu_seconds + excluded.gpu_seconds, student_calls = student_calls + excluded.student_calls`,
      )
      .bind(dayOf(start), seconds, call ? 1 : 0),
  ]);
  return seconds;
}
