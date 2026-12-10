// Comments on a call: anyone can read them, signed-in people can post (one every
// 10 seconds, 280 characters). Backers and doubters argue it out under the call.
//
// Keys:
//   cm:<takeId>      JSON Comment[] (oldest first, last 200 kept)
//   cmrate:<userId>  time of that user's last comment
import type { Hono } from 'hono';
import { z } from 'zod';
import { getCaller } from './auth.js';
import { SLOW_DOWN, userMayWrite, type Env } from './limits.js';
import { kv } from './store.js';
import { claimHandle } from './profile.js';

export interface Comment {
  id: string;
  at: string;
  handle: string;
  text: string;
}

const MAX_KEEP = 200;
const Body = z.object({
  text: z.string().trim().min(1).max(280),
  handle: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_.]+$/),
});

async function read(store: ReturnType<typeof kv>, takeId: string): Promise<Comment[]> {
  try {
    const raw = await store.get(`cm:${takeId}`);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function registerCommentRoutes(app: Hono<{ Bindings: Env }>) {
  app.get('/takes/:id/comments', async (c) => {
    const id = c.req.param('id');
    if (!/^[A-Za-z0-9_-]{2,80}$/.test(id)) return c.json({ comments: [] });
    c.header('Cache-Control', 'public, max-age=10');
    return c.json({ comments: (await read(kv(c.env), id)).slice(-100).reverse() });
  });

  app.post('/takes/:id/comments', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Sign in to comment.' }, 401);
    if (!(await userMayWrite(c.env, me.userId))) return c.json(SLOW_DOWN, 429);
    const id = c.req.param('id');
    if (!/^[A-Za-z0-9_-]{2,80}$/.test(id)) return c.json({ error: 'Unknown call.' }, 404);
    const body = Body.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'Write a comment (up to 280 characters).' }, 400);
    const store = kv(c.env);
    // KV's shortest expiry is 60s, so keep the time and compare it.
    const last = Number((await store.get(`cmrate:${me.userId}`)) ?? 0);
    if (Date.now() - last < 10_000) return c.json({ error: 'One comment every few seconds.' }, 429);
    await store.put(`cmrate:${me.userId}`, String(Date.now()), { expirationTtl: 60 });
    // The handle comes from the account, not the request, so nobody can post as someone else.
    const handle = await claimHandle(store, me.userId, body.data.handle);
    const comment: Comment = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), handle, text: body.data.text };
    await store.put(`cm:${id}`, JSON.stringify([...(await read(store, id)), comment].slice(-MAX_KEEP)));
    return c.json({ comment });
  });
}
