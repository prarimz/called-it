// Live prediction markets from Polymarket's public Gamma API. Read-only:
// buying a position needs a funded account and CLOB auth (later step).
import type { Asset } from '../shared.js';

const GAMMA = 'https://gamma-api.polymarket.com';

/** Guard rails for which markets may go in a basket. */
const MIN_LIQUIDITY_USD = 10_000;
const MIN_DAYS_LEFT = 14;
const BLOCKED_TAGS = /\b(sports|nfl|nba|soccer|esports|tennis|ufc|mlb|nhl|cricket|counter-strike|valorant|tweets?)\b/i;

interface GammaMarket {
  id: string;
  question: string;
  slug: string;
  outcomes?: string;
  outcomePrices?: string;
  active?: boolean;
  closed?: boolean;
  liquidity?: string | number;
  endDate?: string;
  oneDayPriceChange?: number;
}

interface GammaEvent {
  title?: string;
  markets?: GammaMarket[];
}

export const predictionId = (marketId: string) => `pm-${marketId}`;

function toAsset(m: GammaMarket): Asset | null {
  const outcomes = safeJson<string[]>(m.outcomes);
  const prices = safeJson<string[]>(m.outcomePrices);
  if (!outcomes || !prices || outcomes[0] !== 'Yes' || outcomes.length !== 2) return null;
  if (!m.active || m.closed || !m.endDate) return null;
  if (Number(m.liquidity ?? 0) < MIN_LIQUIDITY_USD) return null;
  if ((new Date(m.endDate).getTime() - Date.now()) / 86_400_000 < MIN_DAYS_LEFT) return null;
  if (BLOCKED_TAGS.test(m.question) || BLOCKED_TAGS.test(m.slug)) return null;
  const yes = Number(prices[0]);
  // Near-certain markets pay almost nothing; skip them.
  if (!(yes > 0.03 && yes < 0.97)) return null;

  return {
    id: predictionId(m.id),
    symbol: 'YES',
    name: m.question.replace(/\?$/, ''),
    class: 'Prediction',
    price: yes,
    change24h: (m.oneDayPriceChange ?? 0) * 100,
    tags: m.question.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2),
    source: { polymarket: { marketId: m.id, slug: m.slug, endDate: m.endDate } },
  };
}

function safeJson<T>(s: string | undefined): T | null {
  try {
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

/** Search open Yes/No markets that pass the guard rails. */
export async function searchPredictions(query: string, limit = 6): Promise<Asset[]> {
  const url = `${GAMMA}/public-search?q=${encodeURIComponent(query)}&limit_per_type=10&events_status=active`;
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`Polymarket ${res.status}`);
  const body = (await res.json()) as { events?: GammaEvent[] };
  const out: Asset[] = [];
  for (const e of body.events ?? []) {
    for (const m of e.markets ?? []) {
      const a = toAsset(m);
      if (a && !out.some((x) => x.id === a.id)) out.push(a);
    }
  }
  return out.slice(0, limit);
}
