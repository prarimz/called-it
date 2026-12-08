// Accounts on the server: a unique handle per user, saved practice cash, and the
// public feed of real calls.
//
// Keys:
//   handle:<handle>   the user id that owns this handle (first claim wins)
//   profile:<userId>  JSON { handle }
//   cash:<userId>     practice cash, as a number string
//   feed:index        JSON string[] of public call ids, newest first
import type { Hono } from 'hono';
import { getCaller } from './auth.js';
import { SLOW_DOWN, userMayWrite, type Env, type KV } from './limits.js';
import { getTake, kv, publicTake, type SavedTake } from './store.js';
import { readCash, requestCash } from './integrity.js';

const FEED_MAX = 300;
export const normalizeHandle = (h: unknown) => (typeof h === 'string' ? h.trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 15) : '');

/**
 * The user's handle, claiming one if they have none. Handles are unique: if the wanted
 * one belongs to someone else, a number is added (alex → alex2 → alex3…).
 */
export async function claimHandle(store: KV, userId: string, wanted: string): Promise<string> {
  const existing = await store.get(`profile:${userId}`);
  if (existing) {
    try {
      const h = (JSON.parse(existing) as { handle?: string }).handle;
      if (h) return h;
    } catch {
      // fall through and claim again
    }
  }
  const base = normalizeHandle(wanted) || 'caller';
  for (let n = 1; n < 500; n++) {
    const cand = n === 1 ? base : `${base.slice(0, 15 - String(n).length)}${n}`;
    const owner = await store.get(`handle:${cand}`);
    if (!owner || owner === userId) {
      await store.put(`handle:${cand}`, userId);
      await store.put(`profile:${userId}`, JSON.stringify({ handle: cand }));
      return cand;
    }
  }
  throw new Error('no handle available');
}

/** The handle a user already owns, or null. */
export async function handleOf(store: KV, userId: string): Promise<string | null> {
  try {
    const raw = await store.get(`profile:${userId}`);
    return raw ? ((JSON.parse(raw) as { handle?: string }).handle ?? null) : null;
  } catch {
    return null;
  }
}

async function readFeed(store: KV): Promise<string[]> {
  try {
    const raw = await store.get('feed:index');
    const ids = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** Keep the public feed in step with a saved call: live calls people made (not copies) are listed. */
export async function syncFeed(store: KV, t: SavedTake) {
  const ids = await readFeed(store);
  const listed = ids.includes(t.id);
  const show = t.status === 'live' && !t.copiedFromId;
  if (show && !listed) await store.put('feed:index', JSON.stringify([t.id, ...ids].slice(0, FEED_MAX)));
  if (!show && listed) await store.put('feed:index', JSON.stringify(ids.filter((x) => x !== t.id)));
}
export async function dropFromFeed(store: KV, id: string) {
  const ids = await readFeed(store);
  if (ids.includes(id)) await store.put('feed:index', JSON.stringify(ids.filter((x) => x !== id)));
}

export function registerProfileRoutes(app: Hono<{ Bindings: Env }>) {
  // Claim (or read back) your unique handle.
  app.post('/my/profile', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    if (!(await userMayWrite(c.env, me.userId))) return c.json(SLOW_DOWN, 429);
    const { handle } = ((await c.req.json().catch(() => ({}))) ?? {}) as { handle?: unknown };
    try {
      return c.json({ handle: await claimHandle(kv(c.env), me.userId, String(handle ?? '')) });
    } catch {
      return c.json({ error: 'Couldn’t set up your handle.' }, 500);
    }
  });

  // Practice cash, so it follows you across devices.
  app.get('/my/cash', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    return c.json({ cash: await readCash(kv(c.env), me.userId) });
  });
  app.put('/my/cash', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const { cash } = ((await c.req.json().catch(() => ({}))) ?? {}) as { cash?: unknown };
    if (typeof cash !== 'number' || !Number.isFinite(cash) || cash < 0 || cash > 10_000_000) return c.json({ error: 'Bad amount.' }, 400);
    // A request: the server checks increases (sales and a daily practice allowance) and replies with the real balance.
    return c.json({ ok: true, cash: await requestCash(kv(c.env), me.userId, cash) });
  });

  // Real calls from everyone, newest first.
  app.get('/feed', async (c) => {
    const store = kv(c.env);
    const ids = (await readFeed(store)).slice(0, 100);
    const takes = (await Promise.all(ids.map((id) => getTake(store, id)))).filter((t): t is SavedTake => Boolean(t) && t!.status === 'live');
    c.header('Cache-Control', 'public, max-age=30');
    return c.json({ takes: takes.map(publicTake) });
  });
}
