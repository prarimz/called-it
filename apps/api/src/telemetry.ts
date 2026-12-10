// Error reports and usage counts from the app. No third-party service and no personal
// data: events are names (and a route path), counted per day; errors are logged to
// Cloudflare's Workers logs and the last 50 kept for the summary.
//
// Keys:
//   stats:<YYYY-MM-DD>  JSON { [eventName]: count }  (approximate: KV is eventually consistent)
//   errors:recent       JSON ErrorReport[] (newest first, last 50)
//   ai:<YYYY-MM-DD>     JSON AiUsage (agent news reads: tokens, searches, estimated dollars)
//
// Reading it: GET /api/t/summary?days=7 with header `x-admin-token: <ADMIN_TOKEN>`.
// Set the token once: `npx wrangler secret put ADMIN_TOKEN` (from apps/api).
import type { Hono } from 'hono';
import type { Context } from 'hono';
import { clientIp, type Env, type KV } from './limits.js';
import { kv } from './store.js';

const NAME = /^[a-z][a-z0-9_:.\/-]{0,60}$/;
const MAX_BATCH = 40;
const MAX_ERRORS = 50;

interface ErrorReport {
  at: string;
  message: string;
  stack?: string;
  path?: string;
  ua?: string;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Compare a secret without leaking, through timing, how much of it matched. */
export function sameSecret(given: string, secret: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(secret);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  return diff === 0;
}

async function readJson<T>(store: KV, key: string, fallback: T): Promise<T> {
  try {
    const raw = await store.get(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Route paths without ids, so /take/me-123 and /take/me-456 count as one screen. */
export const cleanPath = (p: unknown) =>
  typeof p === 'string'
    ? p
        .split('?')[0]
        .replace(/\/take\/(?!new$|portfolio$|autopilot$|share$)[^/]+/, '/take/:id')
        .replace(/\/maker\/[^/]+/, '/maker/:handle')
        .slice(0, 60)
    : '';

/** Rate limit for the open endpoints: per visitor and across everyone. Over the limit, the batch is dropped quietly. */
async function allowed(c: Context<{ Bindings: Env }>): Promise<boolean> {
  const env = c.env;
  if (!env) return true;
  if (env.TELEMETRY_PER_IP && !(await env.TELEMETRY_PER_IP.limit({ key: clientIp(c) })).success) return false;
  if (env.TELEMETRY_GLOBAL && !(await env.TELEMETRY_GLOBAL.limit({ key: 'all' })).success) return false;
  return true;
}

export function registerTelemetryRoutes(app: Hono<{ Bindings: Env }>) {
  // A batch of usage events: [{ name }]. Counted per day; one read and one write per batch.
  app.post('/t/events', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { events?: { name?: unknown; path?: unknown }[] } | null;
    const events = (body?.events ?? []).slice(0, MAX_BATCH);
    const names = events
      .map((e) => (typeof e.name === 'string' && NAME.test(e.name) ? (e.name === 'screen' ? `screen:${cleanPath(e.path)}` : e.name) : null))
      .filter((n): n is string => Boolean(n));
    if (!names.length || !(await allowed(c))) return c.body(null, 204);
    const store = kv(c.env);
    const key = `stats:${today()}`;
    const counts = await readJson<Record<string, number>>(store, key, {});
    for (const n of names) counts[n] = (counts[n] ?? 0) + 1;
    await store.put(key, JSON.stringify(counts), { expirationTtl: 120 * 86_400 });
    return c.body(null, 204);
  });

  // A crash or unhandled error from the app.
  app.post('/t/error', async (c) => {
    const b = (await c.req.json().catch(() => null)) as Partial<ErrorReport> | null;
    if (!b || typeof b.message !== 'string' || !(await allowed(c))) return c.body(null, 204);
    const report: ErrorReport = {
      at: new Date().toISOString(),
      message: b.message.slice(0, 500),
      stack: typeof b.stack === 'string' ? b.stack.slice(0, 2000) : undefined,
      path: cleanPath(b.path),
      ua: (c.req.header('user-agent') ?? '').slice(0, 160),
    };
    console.error('app error', JSON.stringify(report));
    const store = kv(c.env);
    const list = await readJson<ErrorReport[]>(store, 'errors:recent', []);
    await store.put('errors:recent', JSON.stringify([report, ...list].slice(0, MAX_ERRORS)));
    return c.body(null, 204);
  });

  // Private summary for the owner: daily counts and recent errors.
  app.get('/t/summary', async (c) => {
    const token = c.env?.ADMIN_TOKEN ?? process.env.ADMIN_TOKEN;
    if (!token || !sameSecret(c.req.header('x-admin-token') ?? '', token)) return c.notFound();
    const store = kv(c.env);
    const days = Math.min(60, Math.max(1, Number(c.req.query('days')) || 7));
    const out: Record<string, Record<string, number>> = {};
    for (let i = 0; i < days; i++) {
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      out[d] = await readJson<Record<string, number>>(store, `stats:${d}`, {});
    }
    const ai: Record<string, AiUsage> = {};
    for (const d of Object.keys(out)) {
      const u = await readJson<AiUsage | null>(store, `ai:${d}`, null);
      if (u) ai[d] = { ...u, usd: Math.round(u.usd * 100) / 100 };
    }
    return c.json({ days: out, ai, errors: await readJson<ErrorReport[]>(store, 'errors:recent', []) });
  });
}

/** AI spend for one day, summed over news reads. Dollars are an estimate from list prices. */
export interface AiUsage {
  reads: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  searches: number;
  usd: number;
}

/** Add one AI call's usage to today's total. */
export async function addAiUsage(store: KV, u: Omit<AiUsage, 'reads'>) {
  const key = `ai:${today()}`;
  const t = await readJson<AiUsage>(store, key, { reads: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0, usd: 0 });
  const next: AiUsage = {
    reads: t.reads + 1,
    input: t.input + u.input,
    output: t.output + u.output,
    cacheRead: t.cacheRead + u.cacheRead,
    cacheWrite: t.cacheWrite + u.cacheWrite,
    searches: t.searches + u.searches,
    usd: t.usd + u.usd,
  };
  await store.put(key, JSON.stringify(next), { expirationTtl: 120 * 86_400 });
}
