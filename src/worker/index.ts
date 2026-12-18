import { createApp } from './app';
import { pruneRateLimits } from './lib/ratelimit';

export { StudentBridge } from './bridge/student-bridge';

const app = createApp();

export default {
  fetch: app.fetch,
  // Tägliches Aufräumen (Cron-Trigger in wrangler.jsonc).
  async scheduled(_controller, env, ctx) {
    const now = Date.now();
    ctx.waitUntil(
      Promise.all([
        pruneRateLimits(env.DB, now),
        env.DB.prepare('DELETE FROM auth_challenges WHERE expires_at < ?').bind(now).run(),
        env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now).run(),
        env.DB.prepare('DELETE FROM error_log WHERE created_at < ?').bind(now - 30 * 24 * 3600_000).run(),
      ]),
    );
  },
} satisfies ExportedHandler<Env>;
