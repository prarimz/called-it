import { assetById, type AssetClass, type Take } from '@called-it/shared';
import { holdingName } from './assetInfo';
import { pricesFor } from './perf';
import { takeTitle } from './themes';

/**
 * Where your money is: by call, by asset across every call, and by asset class.
 * Each call's value is split over its holdings by how each has moved since you went in,
 * then scaled so the parts add up to the call's value exactly. Doubts are bets against a
 * call, not holdings, so they stay one line of their own.
 */

export interface Slice {
  key: string;
  label: string;
  usd: number;
  /** Share of the whole balance, 0–100. */
  pct: number;
  /** Shown in a lighter style (cash, doubts). */
  quiet?: boolean;
  /** Where the row leads. */
  href?: string;
}

export type AllocationView = 'call' | 'asset' | 'class';

/** A live long call's value per holding (cash legs under 'usd'). */
function split(take: Take, live: Record<string, number>): Record<string, number> {
  const prices = pricesFor(take, live);
  const entry = take.entry?.prices ?? {};
  const raw: Record<string, number> = {};
  for (const h of take.portfolio.holdings) {
    const p0 = entry[h.assetId];
    const p1 = prices[h.assetId];
    const move = h.assetId !== 'usd' && p0 && p1 ? p1 / p0 : 1;
    raw[h.assetId] = (raw[h.assetId] ?? 0) + (h.weight / 100) * take.investedUsd * move;
  }
  const sum = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, (v / sum) * take.valueUsd]));
}

export function allocation(takes: Take[], cash: number, live: Record<string, number>, view: AllocationView): Slice[] {
  const open = takes.filter((t) => t.status === 'live');
  const total = cash + open.reduce((s, t) => s + t.valueUsd, 0) || 1;
  const out = new Map<string, Slice>();
  const add = (key: string, label: string, usd: number, extra: Partial<Slice> = {}) => {
    const cur = out.get(key);
    out.set(key, { key, label, usd: (cur?.usd ?? 0) + usd, pct: 0, ...extra });
  };
  for (const t of open) {
    if (view === 'call') {
      add(t.id, t.side === 'short' ? `Doubting ${takeTitle(t)}` : takeTitle(t), t.valueUsd, { href: `/take/${t.id}` });
      continue;
    }
    if (t.side === 'short') {
      add('doubts', 'Doubts', t.valueUsd, { quiet: true });
      continue;
    }
    for (const [id, v] of Object.entries(split(t, live))) {
      if (id === 'usd') add('callcash', 'Cash kept in calls', v, { quiet: true });
      else if (view === 'asset') add(id, holdingName(id), v, { href: `/asset/${encodeURIComponent(id)}` });
      else {
        const cls: AssetClass | 'Other' = assetById(id)?.class ?? 'Other';
        add(cls, CLASS_LABEL[cls] ?? cls, v);
      }
    }
  }
  add('cash', 'Cash', cash, { quiet: true });
  return [...out.values()]
    .filter((s) => s.usd >= 0.005)
    .map((s) => ({ ...s, pct: (s.usd / total) * 100 }))
    // Biggest first; cash and doubts last.
    .sort((a, b) => Number(Boolean(a.quiet)) - Number(Boolean(b.quiet)) || b.usd - a.usd);
}

const CLASS_LABEL: Record<string, string> = { Stock: 'Stocks', Crypto: 'Crypto', Commodity: 'Commodities', Currency: 'Currencies', Prediction: 'Prediction markets', Other: 'Other' };
