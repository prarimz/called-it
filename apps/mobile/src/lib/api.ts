import { Platform } from 'react-native';
import type { Horizon, Risk, Take, TakePortfolio } from '@called-it/shared';

/**
 * EXPO_PUBLIC_API_URL wins (set in apps/mobile/.env.local for dev).
 * The deployed web app is served next to the API, so it falls back to /api.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? '/api' : 'http://localhost:3001/api');

export class ApiError extends Error {}

export async function createTake(text: string, horizon: Horizon, risk: Risk, chat?: { question: string; answer: string }): Promise<TakePortfolio> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/takes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, horizon, risk, chat }),
    });
  } catch {
    throw new ApiError('Can’t reach Called It right now. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => null)) as { portfolio?: TakePortfolio; error?: string } | null;
  if (!res.ok || !data?.portfolio) throw new ApiError(data?.error ?? 'Something went wrong. Try again.');
  return data.portfolio;
}

/** One quick question before building, or an empty question when the take is clear. Never throws. */
export async function clarifyTake(text: string, horizon: Horizon, risk: Risk): Promise<{ question: string; options: string[] }> {
  try {
    const res = await fetch(`${API_URL}/takes/clarify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, horizon, risk }),
    });
    const data = (await res.json().catch(() => null)) as { question?: string; options?: string[] } | null;
    if (!res.ok || !data?.question || !data.options?.length) return { question: '', options: [] };
    return { question: data.question, options: data.options };
  } catch {
    return { question: '', options: [] };
  }
}

/** "Check now": recent news + price moves for a take. Throws ApiError with a friendly message. */
export async function checkTakeNow(t: Take): Promise<NonNullable<Take['check']>> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/takes/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: t.portfolio.title,
        text: t.text,
        falsifier: t.portfolio.falsifier,
        holdings: t.portfolio.holdings.map((h) => ({ assetId: h.assetId, weight: h.weight, theme: h.theme })),
        entry: t.entry ? { prices: t.entry.prices } : undefined,
      }),
    });
  } catch {
    throw new ApiError('Can’t reach Called It right now. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => null)) as { check?: Take['check']; error?: string } | null;
  if (!res.ok || !data?.check) throw new ApiError(data?.error ?? 'Couldn’t check right now. Try again.');
  return data.check;
}
