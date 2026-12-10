import { useEffect, useMemo, useState } from 'react';
import { assetById, registerAssets, type Asset } from '@called-it/shared';
import { API_URL } from './api';
import { reportPrices } from './connection';

/**
 * Everything a call can hold, with live prices: the curated table plus every
 * liquid xStock (tokenized US stocks and ETFs). Fetched once a minute at most,
 * and registered so names and logos resolve anywhere via assetById.
 */
let cache: { at: number; list: Asset[] } | null = null;
let inflight: Promise<Asset[] | null> | null = null;

export async function fetchMarkets(): Promise<Asset[] | null> {
  if (cache && Date.now() - cache.at < 60_000) return cache.list;
  inflight ??= (async () => {
    try {
      const res = await fetch(`${API_URL}/markets`);
      if (!res.ok) {
        reportPrices(false);
        return cache?.list ?? null;
      }
      const data = (await res.json()) as { markets?: Asset[] };
      const list = data.markets ?? [];
      registerAssets(list);
      cache = { at: Date.now(), list };
      reportPrices(true);
      return list;
    } catch {
      reportPrices(false);
      return cache?.list ?? null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Live market list for screens; null while loading, [] if unavailable. */
export function useMarkets(): Asset[] | null {
  const [list, setList] = useState<Asset[] | null>(cache?.list ?? null);
  useEffect(() => {
    let live = true;
    fetchMarkets().then((l) => live && setList(l ?? []));
    return () => {
      live = false;
    };
  }, []);
  return list;
}

/** Live prices by asset id (empty while loading or offline), for valuing calls. */
export function useLivePrices(): Record<string, number> {
  const list = useMarkets();
  return useMemo(() => Object.fromEntries((list ?? []).filter((a) => a.price > 0).map((a) => [a.id, a.price])), [list]);
}

/** Live 24h change for an asset, falling back to the table. */
export function useChange24h(): (id: string) => number | undefined {
  const list = useMarkets();
  return useMemo(() => {
    const m = new Map((list ?? []).map((a) => [a.id, a.change24h]));
    return (id: string) => {
      const v = m.get(id) ?? assetById(id)?.change24h;
      return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    };
  }, [list]);
}

let predCache: { at: number; list: Asset[] } | null = null;

/** Trending prediction markets (Polymarket via Jupiter), registered for names and odds. */
export function usePredictions(enabled: boolean): Asset[] | null {
  const [list, setList] = useState<Asset[] | null>(predCache?.list ?? null);
  useEffect(() => {
    if (!enabled || (predCache && Date.now() - predCache.at < 120_000)) return;
    let live = true;
    fetch(`${API_URL}/predictions`)
      .then((r) => (r.ok ? r.json() : { predictions: [] }))
      .then((d: { predictions?: Asset[] }) => {
        const l = d.predictions ?? [];
        registerAssets(l);
        predCache = { at: Date.now(), list: l };
        if (live) setList(l);
      })
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [enabled]);
  return list;
}

/** A first line for a call about this asset, used when someone taps it. */
export function seedText(a: Asset): string {
  switch (a.class) {
    case 'Prediction':
      return `${a.name} will happen`;
    case 'Currency':
      return `The ${a.name.replace(/ \(.*\)/, '')} gets stronger this year`;
    default:
      return a.change24h >= 0 ? `${a.name} keeps climbing from here` : `${a.name} bounces back`;
  }
}
