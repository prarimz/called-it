import { useEffect, useState } from 'react';
import { registerAssets, type Asset } from '@called-it/shared';
import { API_URL } from './api';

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
      if (!res.ok) return cache?.list ?? null;
      const data = (await res.json()) as { markets?: Asset[] };
      const list = data.markets ?? [];
      registerAssets(list);
      cache = { at: Date.now(), list };
      return list;
    } catch {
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
