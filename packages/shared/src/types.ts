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
}

export interface Holding {
  assetId: string;
  /** Whole percent, all holdings add up to 100. */
  weight: number;
  reason: string;
}

/** What Claude returns for a take (POST /takes). */
export interface TakePortfolio {
  thesis: string;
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
}

export type TakeStatus = 'live' | 'called' | 'missed';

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
  copies: number;
  /** Daily value points for the chart, oldest first. */
  history: number[];
}
