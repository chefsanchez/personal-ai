import { dayOf, monthStartOf } from '../lib/time';
import type { Bindings } from '../types';
import { studentHosting } from './student';

/**
 * Guthaben-Wächter für unser Modell in der Cloud.
 *
 * Es gibt zwei getrennte Konten:
 * - **modal**: Hauptweg mit monatlichem Gratis-Guthaben (Modal Starter). Zählt pro Monat.
 * - **reserve**: RunPod Serverless mit einmal eingezahltem Guthaben. Zählt über alle Tage,
 *   weil es sich nicht nachfüllt.
 *
 * Beide rechnen die Zeit ab, in der eine Grafikkarte läuft: Kaltstart, Anfragen und die
 * Leerlaufzeit bis zum Einschlafen. Der Worker schätzt diese Zeit vorsichtig (eher zu hoch)
 * und nimmt ab BUDGET_STOP_RATIO keine neuen Aufrufe mehr an. Dann geht es zum nächsten Weg
 * (Modal → Reserve → Lehrer). Ohne hinterlegte Karte entstehen ohnehin keine Kosten.
 *
 * Läuft der Schüler auf einem eigenen Server (STUDENT_HOSTING = "self"), gibt es für den
 * Hauptweg kein Guthaben: Es wird nichts gebucht und nichts gesperrt.
 */
export type BudgetAccount = 'modal' | 'reserve';

export interface BudgetConfig {
  /** Erlaubter Betrag: pro Monat (modal: geschenkt + selbst bezahlt) bzw. insgesamt (reserve). */
  limitUsd: number;
  /** Davon geschenkt (Modal-Gratis-Guthaben). */
  freeUsd: number;
  /** Davon selbst bezahlt (Modal-Ausgabenlimit). */
  extraUsd: number;
  stopRatio: number;
  usdPerHour: number;
  idleSeconds: number;
  bootSeconds: number;
}

const COLUMNS: Record<BudgetAccount, { seconds: string; calls: string; awakeKey: string }> = {
  modal: { seconds: 'gpu_seconds', calls: 'student_calls', awakeKey: 'student_awake_until' },
  reserve: { seconds: 'reserve_seconds', calls: 'reserve_calls', awakeKey: 'reserve_awake_until' },
};

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function budgetConfig(env: Bindings, account: BudgetAccount = 'modal'): BudgetConfig {
  const stopRatio = Math.min(1, num(env.BUDGET_STOP_RATIO, 0.9));
  if (account === 'reserve') {
    const limitUsd = num(env.RESERVE_BUDGET_USD, 0);
    return {
      limitUsd,
      freeUsd: 0,
      extraUsd: limitUsd,
      stopRatio,
      usdPerHour: num(env.RESERVE_GPU_USD_PER_HOUR, 2.99),
      idleSeconds: num(env.RESERVE_IDLE_SECONDS, 60),
      bootSeconds: num(env.RESERVE_BOOT_SECONDS, 120),
    };
  }
  const freeUsd = num(env.MODAL_MONTHLY_BUDGET_USD, 30);
  const extraUsd = num(env.MODAL_EXTRA_USD, 0);
  return {
    limitUsd: freeUsd + extraUsd,
    freeUsd,
    extraUsd,
    stopRatio,
    usdPerHour: num(env.STUDENT_GPU_USD_PER_HOUR, 1.99),
    idleSeconds: num(env.STUDENT_IDLE_SECONDS, 300),
    bootSeconds: num(env.STUDENT_BOOT_SECONDS, 120),
  };
}

export interface BudgetState {
  applies: boolean;
  usedUsd: number;
  limitUsd: number;
  freeUsd: number;
  extraUsd: number;
  stopUsd: number;
  ratio: number;
  /** Ab hier keine neuen Aufrufe über dieses Konto. */
  blocked: boolean;
}

async function accountState(db: D1Database, env: Bindings, account: BudgetAccount, now: number): Promise<BudgetState> {
  const config = budgetConfig(env, account);
  const { seconds } = COLUMNS[account];
  const row =
    account === 'modal'
      ? await db
          .prepare(`SELECT COALESCE(SUM(${seconds}), 0) AS seconds FROM budget_daily WHERE day >= ?`)
          .bind(monthStartOf(now))
          .first<{ seconds: number }>()
      : await db.prepare(`SELECT COALESCE(SUM(${seconds}), 0) AS seconds FROM budget_daily`).first<{ seconds: number }>();
  const usedUsd = ((row?.seconds ?? 0) / 3600) * config.usdPerHour;
  // Sicherheitsabstand: (1 - stopRatio) des Gesamtbetrags, aber mindestens 3 $ bzw. 10 %,
  // weil die Buchung nur eine Schätzung ist. Das harte Limit setzt Modal selbst.
  const margin = Math.max(config.limitUsd * (1 - config.stopRatio), Math.min(3, config.limitUsd * 0.1));
  const stopUsd = Math.max(0, config.limitUsd - margin);
  return {
    applies: true,
    usedUsd,
    limitUsd: config.limitUsd,
    freeUsd: config.freeUsd,
    extraUsd: config.extraUsd,
    stopUsd,
    ratio: config.limitUsd > 0 ? usedUsd / config.limitUsd : 1,
    blocked: config.limitUsd <= 0 || usedUsd >= stopUsd,
  };
}

/** Guthaben des Hauptwegs (Modal). Beim eigenen Server gibt es keins. */
export async function budgetState(db: D1Database, env: Bindings, now: number): Promise<BudgetState> {
  if (studentHosting(env) === 'self') {
    return { applies: false, usedUsd: 0, limitUsd: 0, freeUsd: 0, extraUsd: 0, stopUsd: 0, ratio: 0, blocked: false };
  }
  return accountState(db, env, 'modal', now);
}

/** Guthaben der RunPod-Reserve (insgesamt, nicht pro Monat). */
export async function reserveBudgetState(db: D1Database, env: Bindings, now: number): Promise<BudgetState> {
  return accountState(db, env, 'reserve', now);
}

export async function awakeUntil(db: D1Database, account: BudgetAccount = 'modal'): Promise<number> {
  const row = await db.prepare('SELECT value FROM app_state WHERE key = ?').bind(COLUMNS[account].awakeKey).first<{ value: string }>();
  return Number(row?.value ?? 0) || 0;
}

/** Wach-bis-Zeit des Hauptwegs (für „wacht auf …“ und den Status). */
export function studentAwakeUntil(db: D1Database): Promise<number> {
  return awakeUntil(db, 'modal');
}

/**
 * Bucht die geschätzte Laufzeit einer Aktivität von `start` bis `end` auf ein Konto.
 * War die Grafikkarte im Schlaf, kommt der Kaltstart dazu. Danach zählt nur die
 * Verlängerung der Wachzeit (Aktivität + Leerlauf), damit nichts doppelt zählt.
 */
export async function bookActivity(
  db: D1Database,
  env: Bindings,
  account: BudgetAccount,
  start: number,
  end: number,
  { call }: { call: boolean },
): Promise<number> {
  const config = budgetConfig(env, account);
  const { seconds: secondsColumn, calls, awakeKey } = COLUMNS[account];
  const until = await awakeUntil(db, account);
  const newUntil = end + config.idleSeconds * 1000;
  // Beim eigenen Server kostet der Hauptweg nichts; gezählt werden nur die Aufrufe.
  const billed = account === 'reserve' || studentHosting(env) === 'modal';
  let seconds = 0;
  if (billed) {
    if (start > until) seconds = config.bootSeconds + (newUntil - start) / 1000;
    else seconds = Math.max(0, newUntil - until) / 1000;
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO app_state (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (key) DO UPDATE SET value = MAX(CAST(value AS INTEGER), CAST(excluded.value AS INTEGER)), updated_at = excluded.updated_at`,
      )
      .bind(awakeKey, String(Math.max(until, newUntil)), end),
    db
      .prepare(
        `INSERT INTO budget_daily (day, ${secondsColumn}, ${calls}) VALUES (?, ?, ?)
         ON CONFLICT (day) DO UPDATE SET ${secondsColumn} = ${secondsColumn} + excluded.${secondsColumn}, ${calls} = ${calls} + excluded.${calls}`,
      )
      .bind(dayOf(start), seconds, call ? 1 : 0),
  ]);
  return seconds;
}

/** Kurzform für den Hauptweg. */
export function bookStudentActivity(db: D1Database, env: Bindings, start: number, end: number, options: { call: boolean }): Promise<number> {
  return bookActivity(db, env, 'modal', start, end, options);
}
