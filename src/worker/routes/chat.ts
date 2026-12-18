import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { ChatEvent, ChatMessage, ChatMode, ConversationDetail, ConversationSummary, ModelKind, RouteReason } from '../../shared/api';
import { awakeUntil, bookActivity, budgetState, reserveBudgetState } from '../ai/budget';
import { fitHistory, MAX_MESSAGE_CHARS, systemPrompt, titleFrom } from '../ai/prompt';
import { recordUsage, reserveMessage, teacherAvailable } from '../ai/quota';
import { route } from '../ai/router';
import { estimateTokens, type ChatTurn } from '../ai/stream';
import { activeStudent, reserveStudent, streamStudent, studentHosting, type StudentTarget } from '../ai/student';
import { streamTeacher, teacherLabel } from '../ai/teacher';
import { HttpError, id, readJson, str } from '../lib/http';
import { rateLimit } from '../lib/ratelimit';
import { requireUser } from '../lib/session';
import { dayOf, MINUTE } from '../lib/time';
import type { AppEnv } from '../types';

export const chatRoutes = new Hono<AppEnv>();
chatRoutes.use('*', requireUser);

type HistoryItem = { role: 'user' | 'assistant'; content: string };

function privateHistory(value: unknown): HistoryItem[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 60) throw new HttpError(400, 'Verlauf ist ungültig');
  return value.map((item) => {
    const entry = item as { role?: unknown; content?: unknown };
    if ((entry.role !== 'user' && entry.role !== 'assistant') || typeof entry.content !== 'string' || entry.content.length > MAX_MESSAGE_CHARS) {
      throw new HttpError(400, 'Verlauf ist ungültig');
    }
    return { role: entry.role, content: entry.content };
  });
}

chatRoutes.post('/chat', async (c) => {
  const { DB: db } = c.env;
  const env = c.env;
  const deps = c.var.deps;
  const user = c.var.user;
  const now = deps.now();
  const day = dayOf(now);

  await rateLimit(db, `chat:${user.id}`, 20, MINUTE, now);
  const body = await readJson(c.req.raw, 160 * 1024);
  const message = str(body.message, 'Nachricht', { max: MAX_MESSAGE_CHARS, trim: false });
  if (!message.trim()) throw new HttpError(400, 'Nachricht ist leer');
  const requestedMode: ChatMode = body.mode === 'code' ? 'code' : 'chat';
  const isPrivate = body.private === true;
  const wantsTeacher = body.teacher === true;

  // Gespräch und Verlauf laden, bevor Kontingent verbraucht wird.
  let conversationId: string | null = null;
  let mode = requestedMode;
  let history: HistoryItem[];
  if (isPrivate) {
    history = privateHistory(body.history);
  } else if (body.conversationId !== undefined) {
    conversationId = id(body.conversationId, 'conversationId');
    const conversation = await db
      .prepare('SELECT mode FROM conversations WHERE id = ? AND user_id = ?')
      .bind(conversationId, user.id)
      .first<{ mode: ChatMode }>();
    if (!conversation) throw new HttpError(404, 'Chat nicht gefunden', 'NOT_FOUND');
    mode = body.mode === undefined ? conversation.mode : requestedMode;
    const rows = await db
      .prepare(
        `SELECT role, content FROM messages WHERE conversation_id = ? AND status != 'error'
         ORDER BY created_at DESC, rowid DESC LIMIT 30`,
      )
      .bind(conversationId)
      .all<HistoryItem>();
    history = rows.results.reverse();
  } else {
    history = [];
  }

  if (!(await reserveMessage(db, env, user, day))) {
    throw new HttpError(429, 'Dein Tageskontingent ist aufgebraucht. Morgen geht es weiter.', 'QUOTA_EXCEEDED');
  }

  let userMessageId: string | null = null;
  if (!isPrivate) {
    userMessageId = crypto.randomUUID();
    const statements = [];
    if (!conversationId) {
      conversationId = crypto.randomUUID();
      statements.push(
        db
          .prepare('INSERT INTO conversations (id, user_id, title, mode, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(conversationId, user.id, titleFrom(message), mode, now, now),
      );
    } else {
      statements.push(db.prepare('UPDATE conversations SET updated_at = ?, mode = ? WHERE id = ?').bind(now, mode, conversationId));
    }
    statements.push(
      db
        .prepare('INSERT INTO messages (id, conversation_id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(userMessageId, conversationId, user.id, 'user', message, now),
    );
    await db.batch(statements);
  }

  const memories = await db
    .prepare('SELECT content FROM memories WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20')
    .bind(user.id)
    .all<{ content: string }>();
  const turns: ChatTurn[] = [
    { role: 'system', content: systemPrompt(mode, user.name, memories.results.map((m) => m.content)) },
    ...fitHistory([...history, { role: 'user', content: message }]),
  ];

  const [student, budget, reserveBudget, teacherOk, primaryAwakeUntil, reserveAwakeUntil] = await Promise.all([
    activeStudent(db, env),
    budgetState(db, env, now),
    reserveBudgetState(db, env, now),
    teacherAvailable(db, env, user, day),
    awakeUntil(db, 'modal'),
    awakeUntil(db, 'reserve'),
  ]);
  const reserve = reserveStudent(env);
  const primaryUsable = Boolean(student.base) && !budget.blocked;
  const reserveUsable = Boolean(reserve.base) && !reserveBudget.blocked;
  // Unser Modell hat bis zu zwei Wege: erst den Hauptweg, dann die RunPod-Reserve.
  const studentChain: StudentTarget[] = [...(primaryUsable ? [student] : []), ...(reserveUsable ? [reserve] : [])];
  const decision = route({
    text: message,
    mode,
    wantsTeacher,
    studentFailures: 0,
    studentConfigured: Boolean(student.base),
    studentBlocked: budget.blocked,
    reserveUsable,
    teacherAvailable: teacherOk,
  });
  const assistantMessageId = crypto.randomUUID();
  const controller = new AbortController();
  const needsWaking = (target: StudentTarget, at: number) =>
    target.provider === 'reserve' ? at > reserveAwakeUntil : studentHosting(env) === 'modal' && at > primaryAwakeUntil;

  return streamSSE(c, async (stream) => {
    stream.onAbort(() => controller.abort());
    const send = async (event: ChatEvent) => {
      if (stream.aborted || stream.closed) return;
      try {
        await stream.writeSSE({ event: event.type, data: JSON.stringify(event) });
      } catch {
        controller.abort();
      }
    };

    // Die eigentliche Arbeit läuft auch weiter, wenn die Verbindung abreißt,
    // damit die Antwort (oder ihr Teil) gespeichert und richtig gebucht wird.
    const work = (async () => {
      await send({ type: 'meta', conversationId, userMessageId, assistantMessageId });
      let target: ModelKind = decision.target;
      let reason: RouteReason = decision.reason;
      let fallback = decision.fallback;
      let text = '';
      let tokensIn = 0;
      let tokensOut = 0;
      let usageReported = false;
      let teacherUsed = false;
      let status: 'done' | 'partial' | 'error' = 'error';
      let failure: { code: string; message: string } | null = null;
      let label = '';
      const started = deps.now();

      let studentIndex = 0;
      // Höchstens: Hauptweg, Reserve, Lehrer.
      for (let attempt = 0; attempt < 3; attempt++) {
        const current = target === 'student' ? studentChain[studentIndex] : undefined;
        label = current ? current.label : teacherLabel(env);
        await send({ type: 'route', target, label, reason });
        const attemptStart = deps.now();
        // „Wacht auf …“ nur, wenn ein Kaltstart wirklich möglich ist (Cloud-GPU schläft im Leerlauf).
        if (current && needsWaking(current, attemptStart)) await send({ type: 'waking' });
        if (target === 'teacher') teacherUsed = true;
        try {
          if (target === 'student' && !current) throw new Error('Unser Modell ist gerade nicht verfügbar');
          const events = current
            ? streamStudent(env, deps, current, turns, controller.signal)
            : streamTeacher(env, deps, turns, controller.signal);
          for await (const event of events) {
            if (event.type === 'delta') {
              text += event.text;
              await send({ type: 'delta', text: event.text });
            } else {
              tokensIn = event.tokensIn;
              tokensOut = event.tokensOut;
              usageReported = true;
            }
          }
          status = controller.signal.aborted ? 'partial' : 'done';
          failure = null;
          break;
        } catch (error) {
          const messageText = error instanceof Error ? error.message : 'Unbekannter Fehler';
          if (controller.signal.aborted) {
            status = text ? 'partial' : 'error';
            failure = { code: 'ABORTED', message: 'Abgebrochen' };
            break;
          }
          // Vor dem ersten Wort darf gewechselt werden, danach nicht mehr.
          if (!text && target === 'student' && studentIndex + 1 < studentChain.length) {
            studentIndex++;
            reason = 'reserve';
            continue;
          }
          if (!text && fallback) {
            reason = target === 'student' ? 'student_error' : 'teacher_error';
            target = fallback;
            fallback = null;
            studentIndex = 0;
            continue;
          }
          status = text ? 'partial' : 'error';
          failure = { code: target === 'student' ? 'STUDENT_ERROR' : 'TEACHER_ERROR', message: messageText };
          break;
        } finally {
          if (current) {
            const account = current.provider === 'reserve' ? 'reserve' : 'modal';
            await bookActivity(db, env, account, attemptStart, deps.now(), { call: true }).catch(() => undefined);
          }
        }
      }

      if (!usageReported) {
        tokensIn = estimateTokens(turns.map((t) => t.content).join('\n'));
        tokensOut = estimateTokens(text);
      }
      const durationMs = deps.now() - started;
      const statements = [];
      if (!isPrivate && conversationId && text) {
        statements.push(
          db
            .prepare(
              `INSERT INTO messages (id, conversation_id, user_id, role, content, model_kind, model_label, route_reason,
                 tokens_in, tokens_out, duration_ms, status, created_at)
               VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(assistantMessageId, conversationId, user.id, text, target, label, reason, tokensIn, tokensOut, durationMs, status, deps.now()),
          db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').bind(deps.now(), conversationId),
        );
      }
      if (statements.length) await db.batch(statements);
      await recordUsage(db, env, user.id, day, { teacher: teacherUsed, tokensIn, tokensOut });

      if (status === 'error' || (status === 'partial' && failure && failure.code !== 'ABORTED')) {
        await send({
          type: 'error',
          code: failure?.code ?? 'ERROR',
          message: failure?.message ?? 'Die Antwort konnte nicht erzeugt werden',
          partial: Boolean(text),
        });
      } else {
        await send({ type: 'done', messageId: assistantMessageId, label, durationMs, tokensIn, tokensOut });
      }
    })();
    c.executionCtx.waitUntil(work.catch(() => undefined));
    await work;
  });
});

// Gespräche -------------------------------------------------------------

chatRoutes.get('/conversations', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, title, mode, updated_at FROM conversations WHERE user_id = ? AND archived = 0
     ORDER BY updated_at DESC LIMIT 100`,
  )
    .bind(c.var.user.id)
    .all<{ id: string; title: string; mode: ChatMode; updated_at: number }>();
  const conversations: ConversationSummary[] = rows.results.map((r) => ({ id: r.id, title: r.title, mode: r.mode, updatedAt: r.updated_at }));
  return c.json({ conversations });
});

chatRoutes.get('/conversations/:id', async (c) => {
  const conversationId = id(c.req.param('id'), 'Chat');
  const conversation = await c.env.DB.prepare('SELECT id, title, mode, updated_at FROM conversations WHERE id = ? AND user_id = ?')
    .bind(conversationId, c.var.user.id)
    .first<{ id: string; title: string; mode: ChatMode; updated_at: number }>();
  if (!conversation) throw new HttpError(404, 'Chat nicht gefunden', 'NOT_FOUND');
  const rows = await c.env.DB.prepare(
    `SELECT id, role, content, model_kind, model_label, status, created_at FROM messages
     WHERE conversation_id = ? ORDER BY created_at, rowid LIMIT 500`,
  )
    .bind(conversationId)
    .all<{ id: string; role: 'user' | 'assistant'; content: string; model_kind: ModelKind | null; model_label: string | null; status: ChatMessage['status']; created_at: number }>();
  const detail: ConversationDetail = {
    id: conversation.id,
    title: conversation.title,
    mode: conversation.mode,
    updatedAt: conversation.updated_at,
    messages: rows.results.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      modelKind: m.model_kind,
      modelLabel: m.model_label,
      status: m.status,
      createdAt: m.created_at,
    })),
  };
  return c.json(detail);
});

chatRoutes.patch('/conversations/:id', async (c) => {
  const conversationId = id(c.req.param('id'), 'Chat');
  const body = await readJson(c.req.raw);
  const title = body.title === undefined ? null : str(body.title, 'Titel', { max: 80 });
  const archived = body.archived === undefined ? null : body.archived === true ? 1 : 0;
  const result = await c.env.DB.prepare(
    'UPDATE conversations SET title = COALESCE(?, title), archived = COALESCE(?, archived) WHERE id = ? AND user_id = ?',
  )
    .bind(title, archived, conversationId, c.var.user.id)
    .run();
  if (!result.meta.changes) throw new HttpError(404, 'Chat nicht gefunden', 'NOT_FOUND');
  return c.json({ ok: true });
});

chatRoutes.delete('/conversations/:id', async (c) => {
  const conversationId = id(c.req.param('id'), 'Chat');
  const result = await c.env.DB.prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?').bind(conversationId, c.var.user.id).run();
  if (!result.meta.changes) throw new HttpError(404, 'Chat nicht gefunden', 'NOT_FOUND');
  return c.json({ ok: true });
});
