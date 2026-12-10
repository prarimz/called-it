import { useEffect, useState } from 'react';
import { assetById } from '@called-it/shared';
import { DEMO_CONTENT } from './demo';
import { BENCHMARK } from './prices';
import { fetchBacktest } from './sync';

/**
 * The S&P 500 over time, to compare your money against. Real builds ask the backtest API
 * for SPY; demo builds use one fixed sample series that ends at today's table price, so
 * every sample number (your calls' "vs the S&P", Portfolio's comparison) comes from it.
 */

const DAY = 86_400_000;
/** How far back the sample series goes, in days. */
const SPAN = 800;

let sample: number[] | null = null;

/** Daily sample closes, oldest first; the last one is today. Deterministic. */
function sampleSeries(): number[] {
  if (sample) return sample;
  const today = assetById(BENCHMARK)?.price ?? 650;
  let x = 4241;
  const rand = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  // Walk back from today: about 13% a year with ordinary daily noise.
  const back = [today];
  for (let i = 1; i <= SPAN; i++) back.push(back[i - 1] / (1 + 0.13 / 365 + (rand() - 0.5) * 0.016));
  sample = back.reverse();
  return sample;
}

/** The sample S&P close on a given day (demo only). */
export function sampleSpyAt(ms: number, now = Date.now()): number {
  const s = sampleSeries();
  const ago = Math.max(0, Math.min(SPAN, Math.round((now - ms) / DAY)));
  return s[SPAN - ago];
}

/** % the sample S&P moved between two times (demo only). */
export const sampleSpyPct = (from: number, to: number, now = Date.now()) => (sampleSpyAt(to, now) / sampleSpyAt(from, now) - 1) * 100;

/** Daily S&P closes for the last `days` days (oldest first), or null when we don't have them. */
export function useBenchmark(days: number): number[] | null {
  const [real, setReal] = useState<Record<number, number[] | 'none'>>({});
  const span = Math.max(2, Math.min(SPAN, Math.ceil(days)));
  useEffect(() => {
    if (DEMO_CONTENT || real[span]) return;
    let on = true;
    fetchBacktest([{ assetId: BENCHMARK, weight: 100 }], span).then((bt) => {
      if (!on) return;
      const pts = bt && !bt.skipped.length && bt.points.length > 1 ? bt.points.map((p) => p.basket) : null;
      setReal((r) => ({ ...r, [span]: pts ?? 'none' }));
    });
    return () => {
      on = false;
    };
  }, [span, real]);
  if (DEMO_CONTENT) return sampleSeries().slice(-(span + 1));
  const got = real[span];
  return Array.isArray(got) ? got : null;
}
