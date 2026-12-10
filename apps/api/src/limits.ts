// Abuse protection for paid endpoints. Each take calls the AI model (~$0.10-0.15),
// and the API is public, so limit bursts and daily totals. On Node (local
// dev) there are no Cloudflare bindings and every check passes.
import type { Context } from 'hono';

interface RateLimit {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}
export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
}

export interface Env {
  TAKES_PER_IP?: RateLimit;
  TAKES_GLOBAL?: RateLimit;
  TELEMETRY_PER_IP?: RateLimit;
  TELEMETRY_GLOBAL?: RateLimit;
  WRITES_PER_USER?: RateLimit;
  TAKE_BUDGET?: KV;
  TAKES?: KV;
  TAKES_PER_IP_PER_DAY?: string;
  TAKES_PER_DAY?: string;
  ALLOWED_ORIGINS?: string;
  /** Secret for GET /api/t/summary (set with `wrangler secret put ADMIN_TOKEN`). */
  ADMIN_TOKEN?: string;
}

export type Blocked = { error: string; status: 429 };

/** Per-account limit for repeatable writes. True when this write may go ahead. */
export async function userMayWrite(env: Env | undefined, userId: string): Promise<boolean> {
  if (!env?.WRITES_PER_USER) return true;
  return (await env.WRITES_PER_USER.limit({ key: userId })).success;
}
export const SLOW_DOWN = { error: 'Too many in a row. Try again in a minute.' };

const DAY_SECONDS = 26 * 3600; // keep counters a little past midnight UTC

export function clientIp(c: Context<{ Bindings: Env }>): string {
  return c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
}

async function bump(kv: KV, key: string, max: number): Promise<boolean> {
  // KV is eventually consistent, so this is a soft cap (can overshoot by a
  // few under bursts). The per-minute rate limiters cover bursts.
  const n = Number((await kv.get(key)) ?? '0');
  if (n >= max) return false;
  await kv.put(key, String(n + 1), { expirationTtl: DAY_SECONDS });
  return true;
}

/** Returns null if the request may go ahead, or the reason it can't. */
export async function checkTakeLimits(c: Context<{ Bindings: Env }>): Promise<Blocked | null> {
  const env = c.env ?? {};
  const ip = clientIp(c);

  if (env.TAKES_PER_IP && !(await env.TAKES_PER_IP.limit({ key: ip })).success) {
    return { status: 429, error: 'You’re making takes fast. Wait a minute and try again.' };
  }
  if (env.TAKES_GLOBAL && !(await env.TAKES_GLOBAL.limit({ key: 'all' })).success) {
    return { status: 429, error: 'Lots of people are making takes right now. Try again in a minute.' };
  }
  if (env.TAKE_BUDGET) {
    const day = new Date().toISOString().slice(0, 10);
    const perIp = Number(env.TAKES_PER_IP_PER_DAY ?? 15);
    const total = Number(env.TAKES_PER_DAY ?? 300);
    if (!(await bump(env.TAKE_BUDGET, `ip:${ip}:${day}`, perIp))) {
      return { status: 429, error: 'You’ve hit today’s limit for new takes. Come back tomorrow.' };
    }
    if (!(await bump(env.TAKE_BUDGET, `all:${day}`, total))) {
      return { status: 429, error: 'We’ve hit today’s limit for new takes. Come back tomorrow.' };
    }
  }
  return null;
}

/** CORS origins: the deployed site and local dev. */
export function allowedOrigin(origin: string | undefined, env: Env | undefined): string | null {
  if (!origin) return null;
  const list = (env?.ALLOWED_ORIGINS ?? 'http://localhost:8081').split(',').map((s) => s.trim());
  return list.includes(origin) ? origin : null;
}
