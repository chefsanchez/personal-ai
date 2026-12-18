import { Hono } from 'hono';
import type { StatusResponse } from '../../shared/api';
import { awakeUntil, bookStudentActivity, budgetState, reserveBudgetState, studentAwakeUntil } from '../ai/budget';
import { messageLimit, teacherCallLimit, teacherNeuronLimit, teacherToday, usageToday } from '../ai/quota';
import { activeStudent, bridgeStatus, bridgeStub, pingStudent, reserveStudent, studentHosting } from '../ai/student';
import { teacherLabel } from '../ai/teacher';
import { BRIDGE_PROTOCOL } from '../bridge/student-bridge';
import { safeEqual } from '../lib/crypto';
import { HttpError } from '../lib/http';
import { rateLimit } from '../lib/ratelimit';
import { requireUser } from '../lib/session';
import { dayOf, MINUTE } from '../lib/time';
import type { AppEnv } from '../types';

export const statusRoutes = new Hono<AppEnv>();

/**
 * Der eigene Server verbindet sich hier per WebSocket. Der Schlüssel kommt als
 * Unterprotokoll mit (Browser- und Node-WebSockets erlauben keine eigenen Header).
 */
statusRoutes.get('/student/connect', async (c) => {
  if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') throw new HttpError(400, 'WebSocket erwartet');
  const key = c.env.STUDENT_KEY;
  if (!key || key.length < 24) throw new HttpError(503, 'STUDENT_KEY ist nicht gesetzt', 'UNCONFIGURED');
  const protocols = (c.req.header('Sec-WebSocket-Protocol') ?? '').split(',').map((p) => p.trim());
  const offered = protocols.find((p) => p.startsWith('key.'))?.slice(4) ?? '';
  const ip = c.req.header('CF-Connecting-IP') ?? 'local';
  await rateLimit(c.env.DB, `connect:${ip}`, 30, 10 * MINUTE, c.var.deps.now());
  if (!protocols.includes(BRIDGE_PROTOCOL) || !(await safeEqual(offered, key))) {
    throw new HttpError(401, 'Schlüssel stimmt nicht', 'BRIDGE_UNAUTHORIZED');
  }
  const stub = bridgeStub(c.env);
  if (!stub) throw new HttpError(503, 'Brücke ist nicht eingerichtet', 'UNCONFIGURED');
  return stub.fetch(new Request('https://bridge.internal/connect', { headers: c.req.raw.headers }));
});

statusRoutes.use('/status', requireUser);
statusRoutes.use('/student/warm', requireUser);
statusRoutes.use('/student/bridge', requireUser);

statusRoutes.get('/status', async (c) => {
  const db = c.env.DB;
  const env = c.env;
  const now = c.var.deps.now();
  const day = dayOf(now);
  const reserveTarget = reserveStudent(env);
  const [student, budget, primaryAwakeUntil, mine, teacher, reserveBudget, reserveAwakeUntil] = await Promise.all([
    activeStudent(db, env),
    budgetState(db, env, now),
    studentAwakeUntil(db),
    usageToday(db, c.var.user.id, day),
    teacherToday(db, day),
    reserveBudgetState(db, env, now),
    awakeUntil(db, 'reserve'),
  ]);
  const hosting = studentHosting(env);
  const awake = student.transport === 'bridge' ? Boolean(student.base) : primaryAwakeUntil > now;
  const round = (usd: number) => Math.round(usd * 100) / 100;
  const body: StatusResponse = {
    student: {
      configured: Boolean(student.base),
      hosting,
      state: awake ? 'awake' : 'asleep',
      label: student.label,
      blocked: budget.blocked,
    },
    budget: {
      applies: budget.applies,
      usedUsd: round(budget.usedUsd),
      limitUsd: budget.limitUsd,
      freeUsd: budget.freeUsd,
      extraUsd: budget.extraUsd,
      stopUsd: round(budget.stopUsd),
      ratio: budget.ratio,
    },
    reserve: reserveTarget.base
      ? {
          label: reserveTarget.label,
          usedUsd: round(reserveBudget.usedUsd),
          limitUsd: reserveBudget.limitUsd,
          stopUsd: reserveBudget.stopUsd,
          ratio: reserveBudget.ratio,
          blocked: reserveBudget.blocked,
          state: reserveAwakeUntil > now ? 'awake' : 'asleep',
        }
      : null,
    teacher: {
      label: teacherLabel(env),
      neuronsToday: Math.round(teacher.neurons),
      neuronLimit: teacherNeuronLimit(env),
      callsToday: mine.teacherCalls,
      callLimit: teacherCallLimit(env),
    },
    quota: { messagesToday: mine.messages, messageLimit: messageLimit(env, c.var.user) },
  };
  return c.json(body);
});

/** Beim Öffnen der App: Schüler vorwärmen, damit die erste Antwort schneller kommt. */
statusRoutes.post('/student/warm', async (c) => {
  const db = c.env.DB;
  const env = c.env;
  const deps = c.var.deps;
  const now = deps.now();
  const [student, budget, primaryAwakeUntil] = await Promise.all([activeStudent(db, env), budgetState(db, env, now), studentAwakeUntil(db)]);
  if (!student.base) return c.json({ state: 'unavailable' as const });
  // Die Reserve wird nie vorgewärmt: Ihr Guthaben füllt sich nicht nach.
  if (budget.blocked) return c.json({ state: 'budget' as const });
  if (student.transport === 'bridge' || primaryAwakeUntil > now + 60_000) return c.json({ state: 'awake' as const });
  // Höchstens ein Weckruf pro Minute für alle zusammen.
  try {
    await rateLimit(db, 'student:warm', 1, MINUTE, now);
  } catch {
    return c.json({ state: 'warming' as const });
  }
  c.executionCtx.waitUntil(
    (async () => {
      const ok = await pingStudent(env, deps, student);
      if (ok) await bookStudentActivity(db, env, now, deps.now(), { call: false });
    })().catch(() => undefined),
  );
  return c.json({ state: 'warming' as const });
});

/** Für den Betreiberbereich: Ist der eigene Server verbunden, welches Programm, welche Modelle? */
statusRoutes.get('/student/bridge', async (c) => c.json(await bridgeStatus(c.env)));
