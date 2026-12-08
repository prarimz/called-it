import type { Holding, Take, TakeEvent } from '@called-it/shared';
import { API_URL } from './api';
import { DEFAULT_AUTOPILOT } from './mockData';

/**
 * Talks to the saved-takes API. Signed-in calls carry the Privy access token;
 * the auth layer registers how to get it (web only for now). Every call is
 * best-effort: the app keeps working offline or signed out.
 */
let tokenGetter: (() => Promise<string | null>) | null = null;
export const setTokenGetter = (fn: (() => Promise<string | null>) | null) => {
  tokenGetter = fn;
};

async function call<T>(path: string, init: RequestInit = {}, auth = false): Promise<T | null> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = await tokenGetter?.();
    if (!token) return null;
    headers.Authorization = `Bearer ${token}`;
  }
  try {
    const res = await fetch(`${API_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const toWire = (t: Take) => ({
  id: t.id,
  authorHandle: t.authorHandle,
  authorName: t.authorName,
  text: t.text,
  portfolio: t.portfolio,
  investedUsd: t.investedUsd,
  valueUsd: t.valueUsd,
  history: t.history.slice(-400),
  createdAt: t.createdAt,
  resolvesAt: t.resolvesAt,
  status: t.status,
  copies: t.copies,
  copiedFromId: t.copiedFromId,
  practice: t.practice,
  entry: t.entry,
  marketPct: t.marketPct,
  updates: t.updates,
  autopilot: t.autopilot,
});

const fromWire = (t: Omit<Take, 'autopilot'> & { autopilot?: Take['autopilot'] }): Take => ({ ...t, autopilot: t.autopilot ?? DEFAULT_AUTOPILOT });

export const isSignedInSync = () => Boolean(tokenGetter);

/** The signed-in user's access token (for other API helpers), or null. */
export const getAuthToken = async (): Promise<string | null> => (tokenGetter ? tokenGetter() : null);

export async function saveTake(t: Take): Promise<boolean> {
  return Boolean(await call('/my/takes', { method: 'POST', body: JSON.stringify(toWire(t)) }, true));
}

export async function loadMyTakes(): Promise<Take[] | null> {
  const r = await call<{ takes: Take[] }>('/my/takes', {}, true);
  return r ? r.takes.map(fromWire) : null;
}

export async function removeTake(id: string): Promise<void> {
  await call(`/my/takes/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
}

export async function fetchTake(id: string): Promise<Take | null> {
  const r = await call<{ take: Take }>(`/takes/${encodeURIComponent(id)}`);
  return r ? fromWire(r.take) : null;
}

export async function countCopy(id: string): Promise<number | null> {
  // Signed in only: each person counts once per call.
  const r = await call<{ copies: number }>(`/takes/${encodeURIComponent(id)}/copy`, { method: 'POST' }, true);
  return r?.copies ?? null;
}

export async function uploadCardImage(id: string, pngDataUrl: string): Promise<boolean> {
  return Boolean(await call(`/takes/${encodeURIComponent(id)}/image`, { method: 'POST', body: JSON.stringify({ png: pngDataUrl }) }, true));
}

/** Real USDC on the signed-in user's Solana account, read from the chain. */
export async function fetchBalance(address: string): Promise<{ usdc: number; sol: number } | null> {
  return call(`/balance?address=${encodeURIComponent(address)}`, {}, true);
}

export interface Backtest {
  from: number;
  days: number;
  points: { t: number; basket: number; market: number }[];
  skipped: string[];
  coveredPct: number;
}

/** How a basket would have done over the last `days`, next to the market. */
export async function fetchBacktest(holdings: { assetId: string; weight: number }[], days: number): Promise<Backtest | null> {
  return call('/backtest', { method: 'POST', body: JSON.stringify({ holdings, days }) });
}

// The agent (see apps/api/src/agentRuns.ts).

/** What the agent did across your calls, newest first, and the asks still waiting for you. */
export async function loadAgentEvents(): Promise<{ events: TakeEvent[]; pending: string[] } | null> {
  return call<{ events: TakeEvent[]; pending: string[] }>('/my/events', {}, true);
}

/** Approve or turn down a change the agent asked about. */
export async function answerAgent(takeId: string, proposalId: string, approve: boolean): Promise<{ holdings?: Holding[] } | null> {
  // holdings: set when you approved one of the agent's own suggestions, which becomes the call's new mix.
  return call<{ holdings?: Holding[] }>(`/my/takes/${encodeURIComponent(takeId)}/proposals/${encodeURIComponent(proposalId)}`, { method: 'POST', body: JSON.stringify({ approve }) }, true);
}

export interface AgentStatus {
  takeId: string;
  lastRunAt: string | null;
  nextRunAt: string;
  log: { at: string; text: string }[];
  waiting: boolean;
  baseline?: { at: string; prices: Record<string, number>; valueUsd: number } | null;
  news?: AgentNews | null;
  /** How the agent's own ideas have done: scored = judged so far, helped = beat keeping the old mix. */
  record?: { at: string; scored: number; helped: number } | null;
}

/** The agent's last news read: how the call is doing and what it found, with sources. */
export interface AgentNews {
  at: string;
  status: 'on_track' | 'watching' | 'at_risk';
  summary: string;
  signals: { good: boolean; text: string; url?: string | null }[];
  /** What changed since the read before, if anything. */
  changed?: string | null;
}

/** What the agent is doing on each of your calls (last and next check, recent log). */
export async function loadAgentStatus(): Promise<AgentStatus[] | null> {
  const r = await call<{ calls: AgentStatus[] }>('/my/agent', {}, true);
  return r?.calls ?? null;
}

/** Claim (or read back) this account's unique handle. */
export async function claimHandle(handle: string): Promise<string | null> {
  const r = await call<{ handle: string }>('/my/profile', { method: 'POST', body: JSON.stringify({ handle }) }, true);
  return r?.handle ?? null;
}

/** Practice cash saved on the server; null when there's none yet (or offline). */
export async function loadCash(): Promise<number | null> {
  const r = await call<{ cash: number | null }>('/my/cash', {}, true);
  return r && typeof r.cash === 'number' ? r.cash : null;
}
/** Ask the server for this balance. It checks increases and replies with the real balance (null if it couldn't be reached). */
export async function saveCash(cash: number): Promise<number | null> {
  const r = await call<{ cash?: number }>('/my/cash', { method: 'PUT', body: JSON.stringify({ cash }) }, true);
  return r && typeof r.cash === 'number' ? r.cash : null;
}

/** Real calls from everyone (live, not copies), newest first. */
export async function loadFeed(): Promise<Take[]> {
  const r = await call<{ takes: Take[] }>('/feed');
  return r ? r.takes.map(fromWire) : [];
}
