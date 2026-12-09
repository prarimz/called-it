import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { API_URL } from './api';
import { getAuthToken } from './sync';
import { useStore } from '@/state/store';

/**
 * Invite links: `${origin}/?ref=<handle>`. The welcome screen keeps the ref; after
 * sign-in it's sent once. Inviters get $25 added to their cash per friend who joins,
 * credited on their own device when their joined count goes up. All best-effort:
 * demo mode, native and an offline API just show the link.
 */
export const INVITE_BONUS = 25;
const SITE = 'https://called-it.starboydotsolutions.workers.dev';
const REF_KEY = 'foresia.ref';
const CREDITED_KEY = 'foresia.refCredited';

// localStorage with an in-memory fallback, so native never re-credits within a session.
const mem = new Map<string, string>();
const storage = {
  get(k: string): string | null {
    try {
      if (Platform.OS === 'web') return globalThis.localStorage?.getItem(k) ?? null;
    } catch {
      // blocked
    }
    return mem.get(k) ?? null;
  },
  set(k: string, v: string) {
    mem.set(k, v);
    try {
      if (Platform.OS === 'web') globalThis.localStorage?.setItem(k, v);
    } catch {
      // blocked
    }
  },
  remove(k: string) {
    mem.delete(k);
    try {
      if (Platform.OS === 'web') globalThis.localStorage?.removeItem(k);
    } catch {
      // blocked
    }
  },
};

const normalize = (s: string) => s.trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 40);

/** Where links point: this site when it's a real https one, else the live site. */
function siteOrigin(): string {
  try {
    const o = Platform.OS === 'web' ? globalThis.location?.origin : undefined;
    // A dev server's address is never worth sharing; the live site is.
    if (o && /^https:/.test(o) && !/localhost|127\.0\.0\.1/.test(o)) return o;
  } catch {
    // keep the live site
  }
  return SITE;
}

/** Your public profile page, for Share profile. */
export const profileLink = (handle: string) => `${siteOrigin()}/maker/${encodeURIComponent(normalize(handle))}`;

export function inviteLink(handle: string): string {
  const origin = siteOrigin();
  return `${origin}/?ref=${encodeURIComponent(normalize(handle))}`;
}

/** Called by the welcome screen with ?ref=. Keeps the first one seen. */
export function captureRef(ref: string | string[] | undefined) {
  const code = normalize(Array.isArray(ref) ? ref[0] ?? '' : ref ?? '');
  if (code && !storage.get(REF_KEY)) storage.set(REF_KEY, code);
}

async function call<T>(path: string, init: RequestInit = {}, auth = false): Promise<T | null> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) {
    const t = await getAuthToken();
    if (!t) return null;
    headers.Authorization = `Bearer ${t}`;
  }
  try {
    const res = await fetch(`${API_URL}${path}`, { ...init, headers });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

let sending = false;
async function sendStoredRef(myHandle: string) {
  const code = storage.get(REF_KEY);
  if (!code || sending) return;
  if (code === normalize(myHandle)) {
    storage.remove(REF_KEY);
    return;
  }
  sending = true;
  try {
    const r = await call<{ ok: boolean }>('/my/referral', { method: 'POST', body: JSON.stringify({ code, handle: myHandle }) }, true);
    if (r?.ok) storage.remove(REF_KEY);
  } finally {
    sending = false;
  }
}

const readCredited = (handle: string): number => {
  try {
    const v = JSON.parse(storage.get(CREDITED_KEY) ?? 'null') as { handle?: string; count?: number } | null;
    return v?.handle === handle && typeof v.count === 'number' ? v.count : 0;
  } catch {
    return 0;
  }
};

// One count shared by every screen using the hook; refetched at most every 30s.
let cache: { handle: string; joined: number; at: number } | null = null;

/** Your invite link and how many friends joined. Also sends a pending ref and credits new joins. */
export function useReferrals() {
  const { user, creditBonus } = useStore();
  const handle = user?.handle ? normalize(user.handle) : '';
  const real = Boolean(user?.privyId);
  const [joined, setJoined] = useState<number | null>(cache && cache.handle === handle ? cache.joined : null);

  useEffect(() => {
    if (!handle || !real) return;
    let live = true;
    void sendStoredRef(handle);
    if (cache && cache.handle === handle && Date.now() - cache.at < 30_000) {
      setJoined(cache.joined);
      return;
    }
    call<{ joined: number }>(`/referrals/${encodeURIComponent(handle)}`).then((r) => {
      if (!r || typeof r.joined !== 'number') return;
      cache = { handle, joined: r.joined, at: Date.now() };
      // Read-compare-write in one tick so two screens can't credit the same join.
      const before = readCredited(handle);
      if (r.joined > before) {
        storage.set(CREDITED_KEY, JSON.stringify({ handle, count: r.joined }));
        const n = r.joined - before;
        creditBonus(n * INVITE_BONUS, n === 1 ? `A friend joined. +$${INVITE_BONUS} added` : `${n} friends joined. +$${n * INVITE_BONUS} added`);
      }
      if (live) setJoined(r.joined);
    });
    return () => {
      live = false;
    };
  }, [handle, real, creditBonus]);

  return { link: handle ? inviteLink(handle) : null, joined, earned: (joined ?? 0) * INVITE_BONUS };
}
