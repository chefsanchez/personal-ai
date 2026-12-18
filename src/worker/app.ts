import { Hono } from 'hono';
import { authRoutes } from './routes/auth';
import { chatRoutes } from './routes/chat';
import { adminRoutes, meRoutes } from './routes/me';
import { statusRoutes } from './routes/status';
import { apiHeaders, errorBody, HttpError, sameOrigin } from './lib/http';
import type { AppEnv, Deps } from './types';

export function createApp(overrides: Partial<Deps> = {}) {
  const deps: Deps = { fetch: (input, init) => fetch(input, init), now: () => Date.now(), ...overrides };
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.set('deps', deps);
    await next();
  });
  app.use('/api/*', apiHeaders, sameOrigin);

  app.get('/api/health', (c) => c.json({ ok: true }));
  app.route('/api/auth', authRoutes);
  app.route('/api/me', meRoutes);
  app.route('/api/admin', adminRoutes);
  app.route('/api', statusRoutes);
  app.route('/api', chatRoutes);

  app.notFound((c) => c.json(errorBody('Nicht gefunden', 'NOT_FOUND'), 404));
  app.onError(async (error, c) => {
    if (error instanceof HttpError) return c.json(errorBody(error.message, error.code), error.status);
    // Unerwartete Fehler protokollieren, ohne Details nach außen zu geben.
    const detail = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ''}`.slice(0, 4000) : String(error);
    c.executionCtx.waitUntil(
      c.env.DB.prepare('INSERT INTO error_log (user_id, source, message, detail, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(c.var.user?.id ?? null, 'worker', `${c.req.method} ${new URL(c.req.url).pathname}`, detail, deps.now())
        .run()
        .catch(() => undefined),
    );
    return c.json(errorBody('Da ist etwas schiefgelaufen. Bitte versuche es erneut.', 'INTERNAL'), 500);
  });
  return app;
}
