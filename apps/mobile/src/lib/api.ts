import { Platform } from 'react-native';
import type { Horizon, Risk, TakePortfolio } from '@called-it/shared';

/**
 * EXPO_PUBLIC_API_URL wins (set in apps/mobile/.env.local for dev).
 * The deployed web app is served next to the API, so it falls back to /api.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? '/api' : 'http://localhost:3001/api');

export class ApiError extends Error {}

export async function createTake(text: string, horizon: Horizon, risk: Risk): Promise<TakePortfolio> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/takes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, horizon, risk }),
    });
  } catch {
    throw new ApiError('Can’t reach Called It right now. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => null)) as { portfolio?: TakePortfolio; error?: string } | null;
  if (!res.ok || !data?.portfolio) throw new ApiError(data?.error ?? 'Something went wrong. Try again.');
  return data.portfolio;
}
