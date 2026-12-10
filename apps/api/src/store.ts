// Saved takes. On Cloudflare this is the TAKES KV namespace; in local dev
// (Node, no bindings) it falls back to an in-memory map so the app still works.
//
// Keys:
//   take:<id>          JSON SavedTake
//   user:<privyId>     JSON string[] of that user's take ids, newest first
//   img:<id>           base64 PNG of the share card (for link previews)
import type { KV } from './limits.js';

const memory = new Map<string, string>();
const memoryKV: KV = {
  get: async (k) => memory.get(k) ?? null,
  put: async (k, v) => {
    memory.set(k, v);
  },
};

export const kv = (env: { TAKES?: KV } | undefined): KV => env?.TAKES ?? memoryKV;

/** What we keep for a take. Same shape the app uses, plus who owns it. */
export interface SavedTake {
  id: string;
  ownerId: string;
  authorHandle: string;
  authorName: string;
  text: string;
  portfolio: unknown;
  investedUsd: number;
  valueUsd: number;
  history: number[];
  createdAt: string;
  resolvesAt: string;
  status: 'live' | 'called' | 'missed';
  /** Sold before it ended (resolvesAt is then the sale time). */
  sold?: boolean;
  copies: number;
  copiedFromId?: string;
  side?: 'long' | 'short';
  practice?: boolean;
  entry?: { at: string; prices: Record<string, number> };
  marketPct?: number;
  updatedAt: string;
  hasImage?: boolean;
  /** The owner's agent settings (AutopilotSettings). */
  autopilot?: unknown;
}

export async function getTake(store: KV, id: string): Promise<SavedTake | null> {
  const raw = await store.get(`take:${id}`);
  return raw ? (JSON.parse(raw) as SavedTake) : null;
}

export async function putTake(store: KV, t: SavedTake): Promise<void> {
  await store.put(`take:${t.id}`, JSON.stringify(t));
}

export async function listIds(store: KV, ownerId: string): Promise<string[]> {
  const raw = await store.get(`user:${ownerId}`);
  return raw ? (JSON.parse(raw) as string[]) : [];
}

export async function addId(store: KV, ownerId: string, id: string): Promise<void> {
  const ids = await listIds(store, ownerId);
  if (!ids.includes(id)) await store.put(`user:${ownerId}`, JSON.stringify([id, ...ids].slice(0, 200)));
}

export async function removeId(store: KV, ownerId: string, id: string): Promise<void> {
  const ids = await listIds(store, ownerId);
  await store.put(`user:${ownerId}`, JSON.stringify(ids.filter((x) => x !== id)));
}

/** Public view: never expose the owner's Privy id. */
export function publicTake(t: SavedTake) {
  const { ownerId: _o, ...rest } = t;
  return rest;
}
