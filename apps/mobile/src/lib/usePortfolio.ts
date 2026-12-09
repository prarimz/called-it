import { useMemo } from 'react';
import type { Take } from '@called-it/shared';
import { useStore } from '@/state/store';
import { useChange24h } from './markets';
import { soldToday, todayChange } from './perf';
import { balanceSeries, flows, gains, topUps, type BalancePoint } from './ledger';

export interface PortfolioNumbers {
  balance: number;
  cash: number;
  /** What your live calls are worth now. */
  inCalls: number;
  live: Take[];
  /** Net deposits: what you added (deposits and bonuses) less what you withdrew. */
  deposits: number;
  added: number;
  withdrawals: number;
  /** Balance less net deposits. */
  totalReturn: number;
  totalReturnPct: number;
  realised: number;
  unrealised: number;
  /** What's in live calls at cost. */
  invested: number;
  /** Today's move across live calls. */
  today: number;
  /** One point a day since the account opened. */
  series: BalancePoint[];
}

/** Your money in one place, for Home, Portfolio, Profile and Settings. */
export function usePortfolio(): PortfolioNumbers {
  const { takes, ledger, localEvents, cash, totalValue } = useStore();
  const change24 = useChange24h();
  const series = useMemo(() => balanceSeries(takes, ledger, localEvents), [takes, ledger, localEvents]);
  return useMemo(() => {
    const live = takes.filter((t) => t.status === 'live');
    const inCalls = live.reduce((s, t) => s + t.valueUsd, 0);
    const { deposits: added, withdrawals, net: deposits } = flows(ledger);
    const g = gains(takes, ledger);
    const totalReturn = totalValue - deposits;
    return {
      balance: totalValue,
      cash,
      inCalls,
      live,
      deposits,
      added,
      withdrawals,
      totalReturn,
      totalReturnPct: deposits > 0 ? (totalReturn / deposits) * 100 : 0,
      realised: g.realised,
      unrealised: g.unrealised,
      invested: g.invested,
      // Everything held at the start of the day, including what was sold since (up to the sale).
      // Money put in today (a double down) has no move today: each position's share of it is left out,
      // whether it's still held or went out in a part sale.
      today: [
        ...takes.map((t) => ({ t, adds: topUps(localEvents, t.id).map((e) => ({ at: e.at, amount: e.amountUsd })) })),
        ...ledger.flatMap((e) => (e.kind === 'sale' ? [{ t: e.take, adds: e.adds ?? [] }] : [])),
      ]
        .filter(({ t }) => t.status === 'live' || soldToday(t))
        .reduce((s, { t, adds }) => s + todayChange(t, change24, adds.filter((e) => Date.now() - Date.parse(e.at) < 86_400_000).reduce((m, e) => m + e.amount, 0)), 0),
      series,
    };
  }, [takes, ledger, localEvents, cash, totalValue, change24, series]);
}
