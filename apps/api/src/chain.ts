// Chain-backed routes: the real USDC balance of a signed-in user's account,
// and a "what if you'd made this call earlier" back-test on daily prices.
import type { Hono } from 'hono';
import { z } from 'zod';
import { getCaller } from './auth.js';
import type { Env } from './limits.js';
import { dailyHistory, type Series } from './market/history.js';
import { depositBalances, isSolanaAddress } from './market/solana.js';
import { kv } from './store.js';
import { getXStocks } from './market/xstocks.js';

const BENCHMARK = 'spy';
const DAY = 86_400_000;

const BacktestBody = z.object({
  holdings: z.array(z.object({ assetId: z.string().min(1).max(64), weight: z.number().min(0).max(100) })).min(1).max(20),
  days: z.number().int().min(7).max(730),
});

/** Close on or before day t (forward-filled), or null before the series starts. */
function closeAt(series: Series, t: number): number | null {
  let lo = 0;
  let hi = series.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid][0] <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? null : series[found][1];
}

export function registerChainRoutes(app: Hono<{ Bindings: Env }>) {
  // Signed in only, so this can't be used as a free RPC proxy.
  app.get('/balance', async (c) => {
    const caller = await getCaller(c.req.header('Authorization'));
    if (!caller) return c.json({ error: 'Not signed in.' }, 401);
    const address = c.req.query('address')?.trim() ?? '';
    if (!isSolanaAddress(address)) return c.json({ error: 'That address doesn’t look right.' }, 400);
    try {
      const b = await depositBalances(address);
      c.header('Cache-Control', 'no-store');
      return c.json({ address, usdc: b.usdc, sol: b.lamports / 1e9 });
    } catch (e) {
      console.error('balance', e);
      return c.json({ error: 'Couldn’t read the balance right now.' }, 502);
    }
  });

  // How this basket would have done over the last N days, next to the market.
  app.post('/backtest', async (c) => {
    const parsed = BacktestBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Send holdings and days.' }, 400);
    const { holdings, days } = parsed.data;
    const store = kv(c.env);
    await getXStocks(store);

    try {
      const ids = [...new Set([BENCHMARK, ...holdings.map((h) => h.assetId)])];
      const all = await Promise.all(ids.map(async (id) => [id, await dailyHistory(id, store).catch(() => null)] as const));
      const series = new Map(all);
      const market = series.get(BENCHMARK);
      if (!market?.length) return c.json({ error: 'Price history is unavailable right now.' }, 502);

      // Cash is flat; assets without history are left out and the rest re-weighted.
      const used = holdings.filter((h) => h.weight > 0 && (h.assetId === 'usd' || series.get(h.assetId)?.length));
      const skipped = holdings.filter((h) => !used.includes(h)).map((h) => h.assetId);
      const total = used.reduce((s, h) => s + h.weight, 0);
      if (!total) return c.json({ error: 'None of these have price history yet.' }, 422);

      // Start where every included asset (and the market) has a price.
      const today = Math.floor(Date.now() / DAY) * DAY;
      let start = today - days * DAY;
      for (const h of used) {
        const s = series.get(h.assetId);
        if (s?.length) start = Math.max(start, s[0][0]);
      }
      start = Math.max(start, market[0][0]);

      const base = new Map(used.map((h) => [h.assetId, h.assetId === 'usd' ? 1 : closeAt(series.get(h.assetId)!, start)!]));
      const m0 = closeAt(market, start)!;
      const points: { t: number; basket: number; market: number }[] = [];
      for (let t = start; t <= today; t += DAY) {
        let v = 0;
        for (const h of used) {
          const p = h.assetId === 'usd' ? 1 : closeAt(series.get(h.assetId)!, t)!;
          v += (h.weight / total) * (p / base.get(h.assetId)!);
        }
        points.push({ t, basket: v, market: closeAt(market, t)! / m0 });
      }

      c.header('Cache-Control', 'public, max-age=3600');
      return c.json({
        from: start,
        days: Math.round((today - start) / DAY),
        points,
        skipped,
        coveredPct: Math.round((total / holdings.reduce((s, h) => s + h.weight, 0)) * 100),
      });
    } catch (e) {
      console.error('backtest', e);
      return c.json({ error: 'Price history is unavailable right now.' }, 502);
    }
  });
}
