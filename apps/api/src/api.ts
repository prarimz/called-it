import { Anthropic } from '@anthropic-ai/sdk';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { generateTake, TakeError } from './ai/generateTake.js';
import { allowedOrigin, checkTakeLimits, clientIp, type Env } from './limits.js';
import { getLivePrices } from './market/prices.js';
import { quoteBasket } from './market/jupiter.js';
import { searchPredictions } from './market/polymarket.js';
import { TAKE_TEXT, TRADEABLE, assetById, validateBasket } from './shared.js';

const TakeRequest = z.object({
  text: z.string().trim().min(TAKE_TEXT.minLength).max(TAKE_TEXT.maxLength),
  horizon: z.enum(['3mo', '6mo', '1yr', '2yr']),
  risk: z.enum(['Steady', 'Balanced', 'Bold']),
});

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

export const app = new Hono<{ Bindings: Env }>().basePath('/api');

// Browsers on other sites can't call the API. (Same-origin requests from the
// deployed web app don't need CORS.)
app.use('*', cors({ origin: (o, c) => allowedOrigin(o, c.env), allowMethods: ['GET', 'POST'], allowHeaders: ['Content-Type'] }));

app.get('/health', (c) => c.json({ ok: true, ai: Boolean(process.env.ANTHROPIC_API_KEY) }));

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
    const portfolio = await generateTake(anthropic(), body.data.text, body.data.horizon, body.data.risk);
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

// Live prices for every static asset (Pyth, or Jupiter without a Pyth key; cached 30s).
app.get('/prices', async (c) => {
  try {
    const prices = await getLivePrices();
    c.header('Cache-Control', 'public, max-age=15');
    return c.json({ prices: Object.fromEntries(prices) });
  } catch (e) {
    console.error('prices', e);
    return c.json({ error: 'Prices are unavailable right now.' }, 502);
  }
});

// Open prediction markets (Polymarket) that pass our guard rails.
app.get('/predictions', async (c) => {
  const q = c.req.query('q')?.trim();
  if (!q) return c.json({ error: 'Add ?q=' }, 400);
  try {
    return c.json({ predictions: await searchPredictions(q, 10) });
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
async function checkBasket(body: z.infer<typeof BasketRequest>) {
  // Only assets Jupiter can buy today may be in a basket.
  const rules = validateBasket(body.holdings, TRADEABLE);
  const legs = rules.ok ? await quoteBasket(body.holdings, body.amountUsd, assetById) : [];
  const blocked = legs.filter((l) => l.violations?.length || l.status === 'error');
  return { rules, legs, ok: rules.ok && blocked.length === 0 };
}

app.post('/quote', async (c) => {
  const body = BasketRequest.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Invalid basket' }, 400);
  return c.json(await checkBasket(body.data));
});

// Same checks as /quote. Execution needs the user's own account to sign
// (Privy, step 3), so nothing is bought yet and the app records it locally.
app.post('/invest', async (c) => {
  const body = BasketRequest.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Invalid basket' }, 400);
  const result = await checkBasket(body.data);
  return c.json({ ...result, executed: false }, result.rules.ok ? 200 : 422);
});
