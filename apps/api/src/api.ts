import { Anthropic } from '@anthropic-ai/sdk';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { generateTake, TakeError } from './ai/generateTake.js';
import { authConfigured, getCaller } from './auth.js';
import { registerTakeRoutes } from './takes.js';
import { registerChainRoutes } from './chain.js';
import { clarifyTake } from './ai/clarify.js';
import { checkTake } from './ai/checkTake.js';
import { allowedOrigin, checkTakeLimits, clientIp, type Env } from './limits.js';
import { getAllLivePrices } from './market/prices.js';
import { getXStocks } from './market/xstocks.js';
import { kv } from './store.js';
import { quoteBasket } from './market/jupiter.js';
import { predictionPrices, searchJupPredictions, trendingPredictions } from './market/jupPredict.js';
import { TAKE_TEXT, TRADEABLE, assetById, validateBasket } from './shared.js';

const TakeRequest = z.object({
  text: z.string().trim().min(TAKE_TEXT.minLength).max(TAKE_TEXT.maxLength),
  horizon: z.enum(['3mo', '6mo', '1yr', '2yr']),
  risk: z.enum(['Steady', 'Balanced', 'Bold']),
  chat: z.object({ question: z.string().max(200), answer: z.string().max(120) }).optional(),
});

let client: Anthropic | null = null;
export const anthropic = () => (client ??= new Anthropic());

export const app = new Hono<{ Bindings: Env }>().basePath('/api');

// Browsers on other sites can't call the API. (Same-origin requests from the
// deployed web app don't need CORS.)
app.use('*', cors({ origin: (o, c) => allowedOrigin(o, c.env), allowMethods: ['GET', 'POST', 'DELETE'], allowHeaders: ['Content-Type', 'Authorization'] }));

registerTakeRoutes(app);
registerChainRoutes(app);

app.get('/health', (c) => c.json({ ok: true, ai: Boolean(process.env.ANTHROPIC_API_KEY) }));

// Who is signed in, from the Privy access token. 401 if no valid token.
app.get('/me', async (c) => {
  if (!authConfigured()) return c.json({ error: 'Sign-in is not set up on this server.' }, 503);
  const caller = await getCaller(c.req.header('Authorization'));
  if (!caller) return c.json({ error: 'Not signed in.' }, 401);
  return c.json({ userId: caller.userId });
});

// One quick question before building, when the take could go several ways.
app.post('/takes/clarify', async (c) => {
  const body = TakeRequest.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Write a bit more about what you think will happen.' }, 400);
  if (!process.env.ANTHROPIC_API_KEY) return c.json({ question: '', options: [] });
  // Burst limit only; the daily budget is spent by the build itself.
  const env = c.env ?? {};
  if (env.TAKES_PER_IP && !(await env.TAKES_PER_IP.limit({ key: `clarify:${clientIp(c)}` })).success) {
    return c.json({ question: '', options: [] });
  }
  try {
    return c.json(await clarifyTake(anthropic(), body.data.text, body.data.horizon, body.data.risk));
  } catch (e) {
    console.warn('POST /takes/clarify failed', e);
    return c.json({ question: '', options: [] });
  }
});

const CheckRequest = z.object({
  title: z.string().max(80).optional(),
  text: z.string().trim().min(TAKE_TEXT.minLength).max(TAKE_TEXT.maxLength),
  falsifier: z.string().max(400).optional(),
  holdings: z.array(z.object({ assetId: z.string().max(40), weight: z.number(), theme: z.string().max(40).optional() })).min(1).max(20),
  entry: z.object({ prices: z.record(z.string().max(40), z.number()) }).optional(),
});

// "Check now": recent news + price moves since the take was made.
app.post('/takes/check', async (c) => {
  const body = CheckRequest.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'That take looks malformed.' }, 400);
  if (!process.env.ANTHROPIC_API_KEY) return c.json({ error: 'Our AI is offline right now.' }, 503);
  const blocked = await checkTakeLimits(c);
  if (blocked) return c.json({ error: blocked.error }, blocked.status);

  const moves: Record<string, number> = {};
  const entry = body.data.entry?.prices;
  if (entry) {
    try {
      const live: Map<string, { price: number }> = await getAllLivePrices(await getXStocks(kv(c.env)));
      for (const [id, p] of await predictionPrices(body.data.holdings.map((h) => h.assetId))) live.set(id, p);
      for (const h of body.data.holdings) {
        const p0 = entry[h.assetId];
        const p1 = live.get(h.assetId)?.price;
        if (p0 && p1) moves[h.assetId] = ((p1 - p0) / p0) * 100;
      }
    } catch {
      // News-only check if prices are down.
    }
  }
  try {
    const check = await checkTake(anthropic(), { ...body.data, moves });
    return c.json({ check });
  } catch (e) {
    console.warn('POST /takes/check failed', e);
    return c.json({ error: 'Couldn’t check right now. Try again in a minute.' }, 502);
  }
});

app.post('/takes', async (c) => {
  const body = TakeRequest.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Write a bit more about what you think will happen.' }, 400);

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('ANTHROPIC_API_KEY is not set');
    return c.json({ error: 'Our AI is offline right now.' }, 503);
  }

  const blocked = await checkTakeLimits(c);
  if (blocked) {
    console.warn(`POST /takes limited (${clientIp(c)}): ${blocked.error}`);
    return c.json({ error: blocked.error }, blocked.status);
  }

  const started = Date.now();
  try {
    const pool = [...TRADEABLE, ...(await getXStocks(kv(c.env)))];
    const portfolio = await generateTake(anthropic(), body.data.text, body.data.horizon, body.data.risk, body.data.chat, pool);
    console.log(`POST /takes ok in ${Date.now() - started}ms (${portfolio.holdings.length} holdings)`);
    return c.json({ portfolio });
  } catch (e) {
    if (e instanceof TakeError) {
      console.warn(`POST /takes ${e.code}: ${e.message}`);
      return c.json({ error: e.message }, e.code === 'refused' ? 422 : 502);
    }
    if (e instanceof Anthropic.RateLimitError) return c.json({ error: 'Lots of people are making takes right now. Try again in a minute.' }, 429);
    if (e instanceof Anthropic.AuthenticationError) {
      console.error('Anthropic auth failed: check ANTHROPIC_API_KEY');
      return c.json({ error: 'Our AI is offline right now.' }, 503);
    }
    if (e instanceof Anthropic.APIError) {
      console.error(`Anthropic API error ${e.status}: ${e.message}`);
      return c.json({ error: 'Our AI had a hiccup. Try again.' }, 502);
    }
    console.error(e);
    return c.json({ error: 'Something went wrong. Try again.' }, 500);
  }
});

// Live prices for every asset a call can hold: the curated table plus liquid xStocks (cached 30s).
// ?ids=jp-... adds live Yes odds for prediction markets the caller holds.
app.get('/prices', async (c) => {
  try {
    const prices: Map<string, unknown> = await getAllLivePrices(await getXStocks(kv(c.env)));
    const ids = (c.req.query('ids') ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('jp-'));
    if (ids.length) for (const [id, p] of await predictionPrices(ids)) prices.set(id, { assetId: id, price: p.price, change24h: null, settled: p.settled, source: 'jupiter-prediction' });
    c.header('Cache-Control', 'public, max-age=15');
    return c.json({ prices: Object.fromEntries(prices) });
  } catch (e) {
    console.error('prices', e);
    return c.json({ error: 'Prices are unavailable right now.' }, 502);
  }
});

/** Everything a call can hold, with live prices. Shared by /markets and the MCP server. */
export async function listMarkets(env: Env | undefined) {
  const xs = await getXStocks(kv(env));
  const all = [...TRADEABLE.filter((a) => a.id !== 'usd'), ...xs];
  const live = await getAllLivePrices(xs);
  return all
    .map((a) => {
      const p = live.get(a.id);
      return { id: a.id, symbol: a.symbol, name: a.name, class: a.class, tags: a.tags, logo: a.logo, price: p?.price ?? a.price, change24h: p ? p.change24h : null, source: a.source?.mint ? { mint: a.source.mint, decimals: a.source.decimals } : undefined };
    })
    .filter((m) => m.price > 0);
}

// Everything a call can hold, with live prices: curated table plus liquid xStocks.
app.get('/markets', async (c) => {
  try {
    const markets = await listMarkets(c.env);
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ markets });
  } catch (e) {
    console.error('markets', e);
    return c.json({ error: 'Markets are unavailable right now.' }, 502);
  }
});

// Open prediction markets (Polymarket via Jupiter, buyable on Solana) that pass our guard rails.
// No ?q= returns what's trending.
app.get('/predictions', async (c) => {
  const q = c.req.query('q')?.trim();
  try {
    if (!q) {
      c.header('Cache-Control', 'public, max-age=120');
      return c.json({ predictions: await trendingPredictions(kv(c.env)) });
    }
    return c.json({ predictions: await searchJupPredictions(q, 10) });
  } catch (e) {
    console.error('predictions', e);
    return c.json({ error: 'Predictions are unavailable right now.' }, 502);
  }
});

const BasketRequest = z.object({
  amountUsd: z.number().positive().max(100_000),
  holdings: z.array(z.object({ assetId: z.string(), weight: z.number().int(), reason: z.string() })).min(1).max(12),
});

/** Check a basket and price every leg with Jupiter. Nothing is bought. */
async function checkBasket(body: z.infer<typeof BasketRequest>, pool: typeof TRADEABLE) {
  // Only assets Jupiter can buy today may be in a basket.
  const rules = validateBasket(body.holdings, pool);
  const legs = rules.ok ? await quoteBasket(body.holdings, body.amountUsd, assetById) : [];
  const blocked = legs.filter((l) => l.violations?.length || l.status === 'error');
  return { rules, legs, ok: rules.ok && blocked.length === 0 };
}

app.post('/quote', async (c) => {
  const body = BasketRequest.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Invalid basket' }, 400);
  return c.json(await checkBasket(body.data, [...TRADEABLE, ...(await getXStocks(kv(c.env)))]));
});

// Same checks as /quote. Execution needs the user's own account to sign
// (Privy, step 3), so nothing is bought yet and the app records it locally.
app.post('/invest', async (c) => {
  const body = BasketRequest.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Invalid basket' }, 400);
  const result = await checkBasket(body.data, [...TRADEABLE, ...(await getXStocks(kv(c.env)))]);
  return c.json({ ...result, executed: false }, result.rules.ok ? 200 : 422);
});
