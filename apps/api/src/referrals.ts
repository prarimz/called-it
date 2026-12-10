// Invites: who brought whom. The code is the inviter's handle, lowercased.
//
// Keys:
//   refby:<userId>   the code that user joined with (set once)
//   refs:<code>      JSON string[] of user ids who joined with that code
import type { Hono } from 'hono';
import { getCaller } from './auth.js';
import { SLOW_DOWN, userMayWrite, type Env } from './limits.js';
import { kv } from './store.js';

const MAX_REFS = 1000;
const normalize = (code: unknown) => (typeof code === 'string' ? code.trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 40) : '');

async function readRefs(store: ReturnType<typeof kv>, code: string): Promise<string[]> {
  try {
    const raw = await store.get(`refs:${code}`);
    const ids = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function registerReferralRoutes(app: Hono<{ Bindings: Env }>) {
  // Record once that the signed-in user joined through `code`.
  app.post('/my/referral', async (c) => {
    const me = await getCaller(c.req.header('Authorization'));
    if (!me) return c.json({ error: 'Not signed in.' }, 401);
    if (!(await userMayWrite(c.env, me.userId))) return c.json(SLOW_DOWN, 429);
    let body: { code?: unknown; handle?: unknown } = {};
    try {
      body = await c.req.json();
    } catch {
      // empty or bad body
    }
    const code = normalize(body.code);
    if (!code) return c.json({ error: 'No code.' }, 400);
    const store = kv(c.env);
    // Codes are claimed handles (unique per account); ignore unknown codes and your own.
    const owner = await store.get(`handle:${code}`);
    if (!owner || owner === me.userId) return c.json({ ok: true, recorded: false });
    if (await store.get(`refby:${me.userId}`)) return c.json({ ok: true, recorded: false });
    await store.put(`refby:${me.userId}`, code);
    const ids = await readRefs(store, code);
    if (!ids.includes(me.userId) && ids.length < MAX_REFS) {
      ids.push(me.userId);
      await store.put(`refs:${code}`, JSON.stringify(ids));
    }
    return c.json({ ok: true, recorded: true });
  });

  // How many people joined with this handle's link.
  app.get('/referrals/:code', async (c) => {
    const code = normalize(c.req.param('code'));
    if (!code) return c.json({ joined: 0 });
    const ids = await readRefs(kv(c.env), code);
    return c.json({ joined: ids.length });
  });
}
