import { assetById, type Take, type TakeEvent } from '@called-it/shared';
import type { Watched } from '@/state/store';
import { NO_AUTO_BACK, type Follow } from './social';
import { DEFAULT_AUTOPILOT, make, sampleEntry, TRENDING, walk, type SampleSpec } from './mockData';
import { sampleSpyPct } from './benchmark';
import { DOUBLE_DOWN_TAG, payoutsDue, valueAt, type CashEntry } from './ledger';
import { resolveDate } from './format';
import { todayChange } from './perf';

/**
 * The account a demo build signs in to: opened about five months ago, topped up a few
 * times, with calls of every kind and age. Built from one place, relative to now, so it
 * always looks current, and every number is made from the same events: the ledger's
 * deposits, each call's daily history, and the sample S&P series.
 */

const DAY = 86_400_000;

export interface DemoAccount {
  bio: string;
  ledger: CashEntry[];
  takes: Take[];
  /** Double downs (the store's local events). */
  events: TakeEvent[];
  following: Record<string, Follow>;
  watching: Record<string, Watched>;
  watchingAssets: Record<string, Watched>;
}

/** A daily path from `start` that ends exactly `endPct` away, with ordinary noise on the way. */
function path(seed: number, days: number, start: number, endPct: number): number[] {
  const n = Math.max(2, Math.round(days) + 1);
  const raw = walk(seed, n, start, 0, 0.02);
  const k = (start * (1 + endPct / 100)) / raw[n - 1];
  return raw.map((v, i) => v * (1 + ((k - 1) * i) / (n - 1)));
}

/** Yesterday's point is set so the chart's last step is the same as the call's "Today". */
function settleToday(t: Take): Take {
  if (t.status !== 'live' || t.history.length < 3) return t;
  const today = todayChange(t, (id) => assetById(id)?.change24h);
  const history = [...t.history];
  history[history.length - 2] = t.valueUsd - today;
  return { ...t, history };
}

export function demoAccount(me: { handle: string; name: string }, now = Date.now()): DemoAccount {
  const ago = (d: number) => new Date(now - d * DAY).toISOString();
  const who = { authorHandle: me.handle, authorName: me.name };
  const spy = (fromDays: number, toDays = 0) => sampleSpyPct(now - fromDays * DAY, now - toDays * DAY, now);

  /** One of your own calls: live (`ends` omitted) or settled `ends` days ago. */
  const own = (p: { id: string; text: string; lead: string; title: string; thesis?: string; horizon: SampleSpec['horizon']; risk: SampleSpec['risk']; made: number; ends?: number; resolvesIn?: number; usd: number; pct: number; seed: number; copies: number; updates?: Take['updates'] }): Take => {
    const live = p.ends === undefined;
    const made = ago(p.made);
    const run = live ? p.made : p.made - p.ends!;
    const marketPct = spy(p.made, p.ends ?? 0);
    const pct = p.pct;
    const verdict = live ? 'live' : pct > 0 && pct > marketPct ? 'called' : 'missed';
    const t = make({
      id: p.id, ...who, text: p.text, lead: p.lead, title: p.title, thesis: p.thesis, horizon: p.horizon, risk: p.risk,
      investedUsd: p.usd, createdAt: made,
      resolvesAt: p.resolvesIn !== undefined ? new Date(now + p.resolvesIn * DAY).toISOString() : live ? resolveDate(new Date(made), p.horizon).toISOString() : ago(p.ends!),
      status: verdict, copies: p.copies, marketPct, practice: true, updates: p.updates,
      history: path(p.seed, run, p.usd, pct),
    });
    return settleToday(t);
  };

  /** Backing (or doubting) a sample call `d` days ago: it moves with that call from then on. */
  const copy = (srcId: string, id: string, d: number, usd: number, side?: 'short'): Take => {
    const src = TRENDING.find((t) => t.id === srcId)!;
    const from = Math.max(Date.parse(src.createdAt), now - d * DAY);
    const base = valueAt(src, from, now);
    const n = Math.max(2, Math.round((now - from) / DAY) + 1);
    const history = Array.from({ length: n }, (_, i) => {
      const r = valueAt(src, from + ((now - from) * i) / (n - 1), now) / base;
      return usd * (side === 'short' ? 2 - r : r);
    });
    const valueUsd = history[n - 1];
    const move = valueAt(src, now, now) / base - 1;
    const marketPct = spy((now - from) / DAY);
    const t: Take = {
      ...src, id, ...(side ? { authorHandle: src.authorHandle, authorName: src.authorName } : who),
      investedUsd: usd, valueUsd, history, createdAt: new Date(from).toISOString(), copiedFromId: src.id, copies: 0, practice: true, updates: undefined,
      // Backs and doubts end when the call they follow ends.
      resolvesAt: src.resolvesAt,
      side, marketPct: side ? undefined : marketPct,
      autopilot: side ? { ...DEFAULT_AUTOPILOT, enabled: false } : DEFAULT_AUTOPILOT,
      // A back holds what its source holds, in the same proportions today (the agent keeps it in line).
      entry: sampleEntry(id, n * 13 + usd, new Date(from).toISOString(), src.portfolio.holdings, move, marketPct, side ? undefined : src.entry?.prices),
    };
    return settleToday(t);
  };

  // Settled ones first, made by their dates against the sample S&P.
  const chipsMkt = spy(150, 58);
  const silverMkt = spy(140, 49);
  const techMkt = spy(112, 22);
  const takes: Take[] = [
    own({ id: 'me-power', text: 'AI needs way more power than people think', lead: 'vst', title: 'Power for AI', thesis: 'Data centers are being built faster than the grid can feed them. Power producers and uranium miners get paid first, whichever AI company wins.', horizon: '6mo', risk: 'Balanced', made: 118, usd: 550, pct: 16.4, seed: 71, copies: 37, updates: [
      { at: ago(64), text: 'Added $150. Two more utilities signed data-center contracts this month.' },
      { at: ago(19), text: 'Vistra ran hard after its earnings. Not trimming; the contracts run for years.' },
    ] }),
    own({ id: 'me-gold', text: 'Gold beats the dollar before spring', lead: 'gold', title: 'Gold Over the Dollar', horizon: '3mo', risk: 'Steady', made: 85, resolvesIn: 5, usd: 300, pct: 6.2, seed: 83, copies: 12 }),
    own({ id: 'me-ev', text: 'EVs cross the tipping point this year', lead: 'tsla', title: 'The EV Tipping Point', horizon: '1yr', risk: 'Bold', made: 57, usd: 250, pct: -8.3, seed: 97, copies: 5 }),
    own({ id: 'me-btc', text: 'Bitcoin hits a new high this year', lead: 'btc', title: 'Bitcoin’s Next High', horizon: '1yr', risk: 'Bold', made: 9, usd: 200, pct: 2.4, seed: 109, copies: 2 }),
    copy('t1', 'me-back-nuclear', 48, 250),
    copy('t6', 'me-back-gold', 11, 100),
    copy('t7', 'me-doubt-robotaxi', 3, 75, 'short'),
    own({ id: 'me-chips', text: 'Chipmakers beat earnings this quarter', lead: 'nvda', title: 'Chips Beat Earnings', horizon: '3mo', risk: 'Bold', made: 150, ends: 58, usd: 300, pct: Math.max(21.5, chipsMkt + 6), seed: 131, copies: 61 }),
    own({ id: 'me-silver', text: 'Silver catches up with gold', lead: 'silver', title: 'Silver Catches Up', horizon: '3mo', risk: 'Steady', made: 140, ends: 49, usd: 250, pct: silverMkt > 2 ? silverMkt - 1.6 : -2.5, seed: 149, copies: 9 }),
    own({ id: 'me-oil', text: 'Oil climbs as supply tightens', lead: 'oil', title: 'Tight Oil', horizon: '3mo', risk: 'Balanced', made: 132, ends: 41, usd: 250, pct: -7.4, seed: 157, copies: 14 }),
    own({ id: 'me-tech', text: 'Big tech rallies into the new year', lead: 'msft', title: 'Big Tech Rally', horizon: '3mo', risk: 'Balanced', made: 112, ends: 22, usd: 200, pct: Math.max(11.8, techMkt + 4), seed: 163, copies: 23 }),
  ];

  // Money in from the bank most months (one top-up by Apple Pay), and one withdrawal.
  const bank = 'Chase checking ••4821';
  const moves: CashEntry[] = [
    { id: 'dep-open', at: ago(154), kind: 'deposit', amount: 1200, method: 'bank', from: bank },
    { id: 'dep-1', at: ago(131), kind: 'deposit', amount: 500, method: 'bank', from: bank },
    { id: 'dep-2', at: ago(96), kind: 'deposit', amount: 250, method: 'bank', from: bank },
    { id: 'wd-1', at: ago(75), kind: 'withdrawal', amount: 200, to: bank },
    { id: 'dep-3', at: ago(60), kind: 'deposit', amount: 500, method: 'bank', from: bank },
    { id: 'dep-4', at: ago(30), kind: 'deposit', amount: 250, method: 'bank', from: bank },
    { id: 'dep-5', at: ago(6), kind: 'deposit', amount: 100, method: 'apple_pay', from: 'Apple Pay' },
  ];
  // Backer earnings, paid into cash on the 1st of each month. Paid money is history: fixed
  // amounts, newest first, on the months the account has been through (one per 1st).
  const PAID = [1.65, 3.0, 3.7, 2.91, 1.03, 0.62];
  const months = payoutsDue(takes, moves, now);
  const ledger = [...moves, ...months.map((e, i) => ({ ...e, amount: PAID[months.length - 1 - i] ?? e.amount }))];

  // The double down on Power for AI, 64 days ago: $400 at the start, $150 more then.
  const power = takes[0];
  const ddAt = ago(64);
  const events: TakeEvent[] = [{ id: `${power.id}${DOUBLE_DOWN_TAG}${ddAt}`, takeId: power.id, at: ddAt, type: 'take.invested', amountUsd: 150, holdings: power.portfolio.holdings }];

  // Calls and markets you keep an eye on, marked where they stood when you started.
  const markOf = (id: string, d: number) => {
    const t = TRENDING.find((x) => x.id === id)!;
    return { at: ago(d), mark: (valueAt(t, Math.max(Date.parse(t.createdAt), now - d * DAY), now) / t.investedUsd - 1) * 100 };
  };
  const priceMark = (id: string, d: number, move: number) => ({ at: ago(d), mark: (assetById(id)?.price ?? 1) / (1 + move) });

  return {
    bio: 'Energy and AI, mostly. Long nuclear.',
    ledger,
    takes,
    events,
    following: { mayar_: NO_AUTO_BACK, 'kofi.a': NO_AUTO_BACK, samo: NO_AUTO_BACK, noor: NO_AUTO_BACK },
    watching: { t3: markOf('t3', 26), t10: markOf('t10', 8) },
    watchingAssets: { nvda: priceMark('nvda', 34, 0.071), btc: priceMark('btc', 15, -0.032), copper: priceMark('copper', 4, 0.012) },
  };
}
