// Saved takes: your own (signed in) and public reads for share links.
import type { Hono } from 'hono';
import { z } from 'zod';
import { getCaller } from './auth.js';
import { SLOW_DOWN, userMayWrite, type Env } from './limits.js';
import { addId, getTake, kv, listIds, publicTake, putTake, removeId, type SavedTake } from './store.js';
import { dropFromAgent, livePrices, readState, syncAgentIndex } from './agentRuns.js';
import { creditSale, spendOnCall, trustedTake } from './integrity.js';
import { dropFromFeed, syncFeed } from './profile.js';

const TakeBody = z.object({
  id: z.string().min(3).max(80).regex(/^[A-Za-z0-9_-]+$/),
  authorHandle: z.string().min(1).max(40),
  authorName: z.string().min(1).max(80),
  text: z.string().min(1).max(2000),
  portfolio: z.object({ holdings: z.array(z.object({ assetId: z.string(), weight: z.number(), basis: z.number().optional() })).min(1).max(20) }).passthrough(),
  investedUsd: z.number().min(0).max(10_000_000),
  valueUsd: z.number().min(0).max(100_000_000),
  history: z.array(z.number()).max(800),
  createdAt: z.string().max(40),
  resolvesAt: z.string().max(40),
  status: z.enum(['live', 'called', 'missed']),
  sold: z.boolean().optional(),
  copies: z.number().int().min(0).optional(),
  copiedFromId: z.string().max(80).optional(),
  side: z.enum(['long', 'short']).optional(),
  practice: z.boolean().optional(),
  entry: z.object({ at: z.string().max(40), prices: z.record(z.string().max(40), z.number()) }).optional(),
  marketPct: z.number().min(-1000).max(100000).optional(),
  autopilot: z.object({ enabled: z.boolean() }).passthrough().optional(),
  updates: z.array(z.object({ at: z.string().max(40), text: z.string().min(1).max(280) })).max(50).optional(),
});

const MAX_IMAGE_B64 = 900_000; // ~650 KB PNG

export function registerTakeRoutes(app: Hono<{ Bindings: Env }>) {
  // Your saved takes, newest first.
  app.get('/my/takes', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const store = kv(c.env);
    const ids = await listIds(store, me.userId);
    const takes = (await Promise.all(ids.map((id) => getTake(store, id)))).filter((t): t is SavedTake => Boolean(t));
    return c.json({ takes: takes.map(publicTake) });
  });

  // Save (create or update) one of your takes.
  app.post('/my/takes', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const raw = await c.req.text();
    if (raw.length > 120_000) return c.json({ error: 'Too large.' }, 413);
    const body = TakeBody.safeParse(JSON.parse(raw || 'null'));
    if (!body.success) return c.json({ error: 'That take looks malformed.' }, 400);
    const store = kv(c.env);
    const existing = await getTake(store, body.data.id);
    if (existing && existing.ownerId !== me.userId) return c.json({ error: 'Not your take.' }, 403);
    if (existing && (existing as SavedTake & { soldAt?: string }).soldAt) return c.json({ error: 'That call was sold.' }, 409);
    // The server sets value, entry prices, status and backers; the app's numbers are only a request.
    const now = new Date();
    const ids = body.data.portfolio.holdings.map((h) => h.assetId);
    const prices = await livePrices(c.env, [...ids, 'spy']);
    const agent = existing ? await readState(store, existing.id) : null;
    const fresh = agent?.lastRunAt && now.getTime() - Date.parse(agent.lastRunAt) < 2 * 3_600_000 ? agent.valueUsd : undefined;
    const saved: SavedTake = {
      ...trustedTake({ ...body.data, copies: 0 }, existing, prices, now, fresh),
      ownerId: me.userId,
      hasImage: existing?.hasImage,
      updatedAt: now.toISOString(),
    };
    // A new call: its money comes out of your balance here, and only if you have it.
    let cash: number | undefined;
    if (!existing) {
      const left = await spendOnCall(store, me.userId, saved.investedUsd);
      if (left === null) return c.json({ error: 'Not enough cash for that.' }, 402);
      cash = left;
    }
    await putTake(store, saved);
    await addId(store, me.userId, saved.id);
    await syncAgentIndex(store, saved);
    await syncFeed(store, saved);
    return c.json({ take: publicTake(saved), cash });
  });

  // Sold: drop it from your list (the public link keeps working) and credit its value
  // (the server's, once) so the app can add it back to your balance.
  app.delete('/my/takes/:id', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const store = kv(c.env);
    const t = await getTake(store, c.req.param('id'));
    if (t && t.ownerId === me.userId && !(t as SavedTake & { soldAt?: string }).soldAt) {
      await creditSale(store, me.userId, t.valueUsd);
      await putTake(store, { ...t, soldAt: new Date().toISOString() } as SavedTake);
    }
    await removeId(store, me.userId, c.req.param('id'));
    await dropFromAgent(kv(c.env), c.req.param('id'));
    await dropFromFeed(kv(c.env), c.req.param('id'));
    return c.json({ ok: true });
  });

  // Anyone can read a take by id (share links).
  app.get('/takes/:id', async (c) => {
    const t = await getTake(kv(c.env), c.req.param('id'));
    if (!t) return c.json({ error: 'Not found.' }, 404);
    return c.json({ take: publicTake(t) });
  });

  // Someone backed it: count the copy.
  // Signed in only, and each person counts once per call.
  app.post('/takes/:id/copy', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    if (!(await userMayWrite(c.env, me.userId))) return c.json(SLOW_DOWN, 429);
    const store = kv(c.env);
    const t = await getTake(store, c.req.param('id'));
    if (!t) return c.json({ error: 'Not found.' }, 404);
    const key = `backed:${t.id}:${me.userId}`;
    if (t.ownerId === me.userId || (await store.get(key))) return c.json({ copies: t.copies });
    await store.put(key, '1');
    t.copies += 1;
    await putTake(store, t);
    return c.json({ copies: t.copies });
  });

  // The owner uploads the rendered share card (PNG, base64) for link previews.
  app.post('/takes/:id/image', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    const store = kv(c.env);
    const t = await getTake(store, c.req.param('id'));
    if (!t || t.ownerId !== me.userId) return c.json({ error: 'Not your take.' }, 403);
    const { png } = (await c.req.json().catch(() => ({}))) as { png?: string };
    const b64 = png?.replace(/^data:image\/png;base64,/, '');
    if (!b64 || b64.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) return c.json({ error: 'Bad image.' }, 400);
    await store.put(`img:${t.id}`, b64);
    if (!t.hasImage) await putTake(store, { ...t, hasImage: true });
    return c.json({ ok: true });
  });

  app.get('/takes/:id/image.png', async (c) => {
    const b64 = await kv(c.env).get(`img:${c.req.param('id')}`);
    if (!b64) return c.notFound();
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300' } });
  });
}
