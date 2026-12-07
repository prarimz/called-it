// Swap quotes from Jupiter. Quotes only for now: executing a swap needs the
// user's account to sign, which arrives with Privy (step 3).
import { RULES, USDC_MINT, validateSlippage, type Asset, type Holding, type Violation } from '../shared.js';

// lite-api is free and rate-limited; set JUPITER_API_KEY to use api.jup.ag.
const BASE = () => (process.env.JUPITER_API_KEY ? 'https://api.jup.ag/swap/v1' : 'https://lite-api.jup.ag/swap/v1');

export interface LegQuote {
  assetId: string;
  amountUsd: number;
  status: 'quoted' | 'not_tradeable' | 'error';
  /** Units of the asset the user would receive. */
  outAmount?: number;
  /** Price impact in basis points. */
  impactBps?: number;
  violations?: Violation[];
  error?: string;
}

export async function quoteLeg(asset: Asset, amountUsd: number): Promise<LegQuote> {
  const mint = asset.source?.mint;
  if (!mint) return { assetId: asset.id, amountUsd, status: 'not_tradeable' };
  if (mint === USDC_MINT) return { assetId: asset.id, amountUsd, status: 'quoted', outAmount: amountUsd, impactBps: 0 };

  const amount = Math.round(amountUsd * 1e6); // USDC has 6 decimals
  const url = `${BASE()}/quote?inputMint=${USDC_MINT}&outputMint=${mint}&amount=${amount}&slippageBps=${RULES.maxSlippageBps}`;
  try {
    const res = await fetch(url, { headers: process.env.JUPITER_API_KEY ? { 'x-api-key': process.env.JUPITER_API_KEY } : {} });
    const body = (await res.json()) as { outAmount?: string; priceImpactPct?: string; error?: string };
    if (!res.ok || !body.outAmount) return { assetId: asset.id, amountUsd, status: 'error', error: body.error ?? `Jupiter ${res.status}` };
    const impactBps = Math.round(Number(body.priceImpactPct ?? 0) * 10_000);
    const check = validateSlippage(impactBps);
    return {
      assetId: asset.id,
      amountUsd,
      status: 'quoted',
      outAmount: Number(body.outAmount) / 10 ** (asset.source?.decimals ?? 6),
      impactBps,
      violations: check.violations,
    };
  } catch (e) {
    return { assetId: asset.id, amountUsd, status: 'error', error: (e as Error).message };
  }
}

/** Quote every leg of a basket. Sequential to stay under the free rate limit. */
export async function quoteBasket(holdings: Holding[], amountUsd: number, lookup: (id: string) => Asset | undefined): Promise<LegQuote[]> {
  const out: LegQuote[] = [];
  for (const h of holdings) {
    const a = lookup(h.assetId);
    const legUsd = Math.round(amountUsd * h.weight) / 100;
    if (!a) {
      out.push({ assetId: h.assetId, amountUsd: legUsd, status: 'error', error: 'Unknown asset' });
      continue;
    }
    out.push(await quoteLeg(a, legUsd));
  }
  return out;
}
