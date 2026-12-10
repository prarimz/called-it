// The only asset labels users ever see.
export type AssetClass = 'Stock' | 'Crypto' | 'Commodity' | 'Currency' | 'Prediction';

export type Horizon = '3mo' | '6mo' | '1yr' | '2yr';
export type Risk = 'Steady' | 'Balanced' | 'Bold';

export interface Asset {
  id: string;
  symbol: string;
  name: string;
  class: AssetClass;
  /** Mock price in USD. Replaced by Pyth in step 4. */
  price: number;
  /** 24h change in percent. */
  change24h: number;
  /** Keywords used by asset search. */
  tags: string[];
  /** Logo image URL, for assets outside the curated table (e.g. xStocks from Jupiter). */
  logo?: string;
  /** Where live data and trading come from. Never shown to users. */
  source?: AssetSource;
}

export interface AssetSource {
  /** Pyth price feed id (hex, no 0x). */
  pythId?: string;
  /** Feed quotes the inverse (e.g. USD/JPY for the yen). */
  pythInvert?: boolean;
  /** Fixed price, for cash. */
  fixedPrice?: number;
  /** Solana mint that Jupiter can swap into. Absent = price only for now. */
  mint?: string;
  decimals?: number;
  /** Polymarket market behind a Prediction asset. */
  polymarket?: { marketId: string; slug: string; endDate: string };
  /** Jupiter Prediction Market API market (Polymarket, buyable on Solana). */
  jupPrediction?: { marketId: string; eventId: string; closeTime: string };
}

export interface Holding {
  assetId: string;
  /** Whole percent, all holdings add up to 100. */
  weight: number;
  reason: string;
  /** Short group name this holding belongs to, e.g. "Console makers". Cash ('usd') is its own group. */
  theme?: string;
  /**
   * What this holding cost, in dollars at its entry price, once money has moved between
   * holdings (a change you asked for). Until then it's its weight of what was put in.
   */
  basis?: number;
}

/** A holding's cost at its entry price: its basis, or its weight of what was put in. */
export const holdingCost = (h: Holding, investedUsd: number) => h.basis ?? (h.weight / 100) * investedUsd;

/** What the model returns for a take (POST /takes). */
export interface TakePortfolio {
  /** 2-5 word headline for the take, e.g. "Peptides End Obesity". */
  title?: string;
  thesis: string;
  /** "The idea": a fuller 3-5 sentence case for the take, in plain words. */
  idea?: string;
  /** The clarifying question the AI asked before building, and the answer picked. */
  chat?: { question: string; answer: string };
  horizon: Horizon;
  risk: Risk;
  falsifier: string;
  holdings: Holding[];
  /**
   * Snapshots of any holdings not in the static ASSETS table (live
   * Polymarket predictions). Clients pass these to registerAssets().
   */
  assets?: Asset[];
}

export interface AutopilotSettings {
  enabled: boolean;
  /** Ask the user before any change that moves more than 10% of the basket. */
  askBeforeBigMoves: boolean;
  /** Keep any single holding at or under 35%. */
  capHoldings: boolean;
  /** Alert when news or prices challenge the take. */
  alertOnChallenge: boolean;
  /** Alert if the take gives back gains past a locked-in floor (RULES.gainLockTiers). */
  protectGains?: boolean;

  // Guardrails the user sets. The rules engine enforces them; the AI can't override them.
  /** "Ask me first": every change waits for your OK, not just big ones. */
  askEveryChange?: boolean;
  /** Changes moving more than this share of the basket need your OK. Default RULES.askAboveMovePct. */
  maxMovePct?: number;
  /** Kinds of asset Autopilot may never add (deny list). */
  neverBuy?: AssetClass[];
  /** Pause and ask if the call falls this much within a day. Default RULES.dailyDrawdownPausePct. */
  pauseOnDropPct?: number;

  // Exit rules: when to get out. 0 or missing = off. Never sells on its own; it asks.
  /** Offer to sell once the call is up this much from what was put in. */
  takeProfitPct?: number;
  /** Offer to sell once the call is down this much from what was put in. */
  stopLossPct?: number;
}

export type TakeStatus = 'live' | 'called' | 'missed';

/** A short note the maker posts on their own call as it plays out. */
export interface TakeUpdate {
  at: string;
  text: string;
}

export const TAKE_UPDATE_MAX = 280;

export interface Take {
  id: string;
  authorHandle: string;
  authorName: string;
  text: string;
  portfolio: TakePortfolio;
  investedUsd: number;
  valueUsd: number;
  createdAt: string;
  resolvesAt: string;
  status: TakeStatus;
  autopilot: AutopilotSettings;
  copiedFromId?: string;
  /**
   * 'short' means you doubt the call: the position gains when the call's portfolio falls
   * and loses when it rises, never below zero. Missing means 'long' (you believe it).
   */
  side?: 'long' | 'short';
  /** Practice (paper) money rather than real money. */
  practice?: boolean;
  /** Real prices when the take was made, so it can be valued on live prices. */
  entry?: { at: string; prices: Record<string, number> };
  /** How the S&P 500 (SPY) has moved since the take was made, in percent. */
  marketPct?: number;
  copies: number;
  /** Sold before it ended: `resolvesAt` is then when it was sold and `valueUsd` what it paid. */
  sold?: boolean;
  /** Daily value points for the chart, oldest first. */
  history: number[];
  /** The maker's own updates, oldest first. */
  updates?: TakeUpdate[];
  /** Where the agent measures value from after its last change (from the API). Client-only. */
  baseline?: { at: string; prices: Record<string, number>; valueUsd: number };
}
