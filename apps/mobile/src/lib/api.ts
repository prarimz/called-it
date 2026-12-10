import { Platform } from 'react-native';
import type { Horizon, Risk, TakePortfolio } from '@called-it/shared';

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
    throw new ApiError('Can’t reach Foresia right now. Check your connection and try again.');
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

export interface LinkDraft {
  call: string;
  horizon: Horizon;
  risk: Risk;
  source: { title: string; site: string };
}

/** Call from a headline: the API reads the link and drafts a call. Throws ApiError with a message to show. */
export async function draftFromLink(url: string): Promise<LinkDraft> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/takes/from-link`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
  } catch {
    throw new ApiError('Can’t reach Foresia right now.');
  }
  const data = (await res.json().catch(() => null)) as { draft?: LinkDraft; error?: string } | null;
  if (!res.ok || !data?.draft) throw new ApiError(data?.error ?? 'Couldn’t read that link.');
  return data.draft;
}
