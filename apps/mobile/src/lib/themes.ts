import { assetById, type Holding, type Take, type TakePortfolio } from '@called-it/shared';
import { headline } from './mockAi';

export interface ThemeGroup {
  name: string;
  weight: number;
  holdings: Holding[];
  cash: boolean;
}

/** Headline for a take: the AI's title, or the first words of what they wrote. */
export function titleOf(p: Pick<TakePortfolio, 'title'> | undefined, text: string): string {
  return p?.title?.trim() || headline(text);
}

export const takeTitle = (t: Take) => titleOf(t.portfolio, t.text);

/** Holdings grouped by theme, biggest first, cash always last. */
export function groupThemes(holdings: Holding[]): ThemeGroup[] {
  const map = new Map<string, ThemeGroup>();
  for (const h of holdings) {
    const cash = h.assetId === 'usd';
    const name = cash ? 'Cash' : h.theme?.trim() || assetById(h.assetId)?.class || 'Other';
    const g = map.get(name) ?? { name, weight: 0, holdings: [], cash };
    g.weight += h.weight;
    g.holdings.push(h);
    map.set(name, g);
  }
  return [...map.values()].sort((a, b) => (a.cash ? 1 : b.cash ? -1 : b.weight - a.weight));
}

/** Blues from deep to light for theme bars; cash is drawn as an empty box. */
export const THEME_SHADES = ['#06332E', '#08574D', '#0B7366', '#3E9E91', '#86C6BC', '#C4E4DF'];
