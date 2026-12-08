import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { registerAssets, TAKE_UPDATE_MAX, type AutopilotSettings, type Holding, type Horizon, type Risk, type Take, type TakePortfolio } from '@called-it/shared';
import { DEFAULT_AUTOPILOT, TRENDING, RESOLVED, walk } from '@/lib/mockData';
import { mockGenerate } from '@/lib/mockAi';
import { createTake } from '@/lib/api';
import { claimHandle, countCopy, isSignedInSync, loadCash, loadFeed, removeTake, saveCash, saveTake } from '@/lib/sync';
import { useAlerts } from '@/lib/alerts';
import { track } from '@/lib/telemetry';
import { fetchPrices, heldPredictionIds, pickPrices, valueOnPrices } from '@/lib/prices';
import { resolveDate } from '@/lib/format';

export type SignInMethod = 'apple' | 'google' | 'email';
export type PayMethod = 'applepay' | 'card' | 'bank' | 'usdc';

interface User {
  name: string;
  handle: string;
  method: SignInMethod;
  /** Set when signed in with a real account (Privy on web). */
  email?: string;
  /** The user's Solana account address, created at sign-in. */
  wallet?: string;
  privyId?: string;
}

export type Profile = Partial<Pick<User, 'name' | 'handle' | 'email' | 'wallet' | 'privyId'>>;

export interface Draft {
  text: string;
  horizon: Horizon;
  risk: Risk;
  portfolio?: TakePortfolio;
  copiedFrom?: Take;
  /** The clarifying question asked before building, and the answer picked. */
  chat?: { question: string; answer: string };
  amount: number;
  autopilot: AutopilotSettings;
}

const EMPTY_DRAFT: Draft = { text: '', horizon: '1yr', risk: 'Balanced', amount: 100, autopilot: DEFAULT_AUTOPILOT };

interface Store {
  user: User | null;
  cash: number;
  takes: Take[];
  trending: Take[];
  resolved: Take[];
  draft: Draft;
  totalValue: number;
  signIn: (m: SignInMethod, profile?: Profile) => void;
  signOut: () => void;
  addMoney: (amount: number, method: PayMethod) => void;
  /** Practice-money bonus (e.g. a friend joined through your link), with a toast. */
  creditPractice: (amount: number, note: string) => void;
  updateDraft: (patch: Partial<Draft>) => void;
  resetDraft: () => void;
  generate: () => Promise<TakePortfolio>;
  copyTake: (t: Take) => void;
  invest: () => Take;
  setTakeAutopilot: (id: string, a: AutopilotSettings) => void;
  /** Mock sell: the take's current value goes back to cash. Step 4 does it for real. */
  sellTake: (id: string) => void;
  /** One-shot message for Home to show, e.g. after investing. */
  notice: string | null;
  clearNotice: () => void;
  /** Makers you follow, by handle. autoCopyUsd > 0 means new calls get copied with that amount. Mock until the backend. */
  /** Quick copy: Believe backs a take instantly with this many dollars (0 = off). */
  quickCopyUsd: number;
  setQuickCopyUsd: (usd: number) => void;
  /** Back someone's take right away with the quick-copy amount. Null if quick copy is off or cash is short. */
  quickCopy: (t: Take) => Take | null;
  following: Record<string, { autoCopyUsd: number }>;
  /** Takes fetched from the server (other people's share links). */
  remote: Record<string, Take>;
  cacheTake: (t: Take) => void;
  /** Replace your takes with the ones saved on your account (after sign-in). */
  loadTakes: (ts: Take[]) => void;
  /** Re-price takes made with real entry prices, and how the market did since. */
  refreshValues: () => Promise<void>;
  /** Store a take's latest check (and save it). */
  /** Post a short update on one of your own calls. */
  addTakeUpdate: (id: string, text: string) => void;
  /** Apply a basket change you approved (from Ask the agent). */
  setTakeHoldings: (id: string, holdings: Holding[]) => void;
  toggleFollow: (handle: string) => void;
  /** Calls you follow without backing, by id. Kept on this device. */
  watching: Record<string, true>;
  toggleWatch: (id: string) => void;
  setAutoCopy: (handle: string, usd: number) => void;
}

const Ctx = createContext<Store | null>(null);

const WATCH_KEY = 'foresia.watching';
// Web only for now: localStorage can be missing or throw (private mode, blocked storage).
function loadWatching(): Record<string, true> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(WATCH_KEY) : null;
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? Object.fromEntries(ids.filter((x): x is string => typeof x === 'string').map((x) => [x, true as const])) : {};
  } catch {
    return {};
  }
}
function saveWatching(w: Record<string, true>) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(WATCH_KEY, JSON.stringify(Object.keys(w)));
  } catch {
    // Not persisted; still works for this session.
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [cash, setCash] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);
  // Latest takes for callbacks that shouldn't re-create on every change.
  const takesRef = useRef(takes);
  takesRef.current = takes;
  const [trending, setTrending] = useState<Take[]>(TRENDING);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [notice, setNotice] = useState<string | null>(null);
  const [remote, setRemote] = useState<Record<string, Take>>({});
  const [quickCopyUsd, setQuickCopyUsd] = useState(0);
  const cacheTake = useCallback((t: Take) => {
    registerAssets(t.portfolio.assets);
    setRemote((r) => ({ ...r, [t.id]: t }));
  }, []);
  const loadTakes = useCallback((ts: Take[]) => {
    for (const t of ts) registerAssets(t.portfolio.assets);
    setTakes((mine) => {
      // Keep anything made locally that the server doesn't have yet.
      const ids = new Set(ts.map((t) => t.id));
      return [...ts, ...mine.filter((t) => !ids.has(t.id))];
    });
  }, []);
  // New accounts follow nobody: "From people you follow" should only show people you chose.
  const [following, setFollowing] = useState<Record<string, { autoCopyUsd: number }>>({});
  const toggleFollow = useCallback((handle: string) => {
    setFollowing((f) => {
      const next = { ...f };
      if (next[handle]) delete next[handle];
      else next[handle] = { autoCopyUsd: 0 };
      return next;
    });
  }, []);
  const [watching, setWatching] = useState<Record<string, true>>(loadWatching);
  const toggleWatch = useCallback((id: string) => {
    setWatching((w) => {
      const next = { ...w };
      if (next[id]) delete next[id];
      else next[id] = true;
      saveWatching(next);
      return next;
    });
  }, []);
  const setAutoCopy = useCallback((handle: string, usd: number) => {
    setFollowing((f) => ({ ...f, [handle]: { autoCopyUsd: usd } }));
  }, []);
  const clearNotice = useCallback(() => setNotice(null), []);

  // Real calls from other people join the sample ones in Explore and Home.
  useEffect(() => {
    let live = true;
    loadFeed().then((feed) => {
      if (!live || !feed.length) return;
      for (const t of feed) registerAssets(t.portfolio.assets);
      setTrending((cur) => [...feed.filter((f) => !cur.some((c) => c.id === f.id)), ...cur]);
    });
    return () => {
      live = false;
    };
  }, []);

  // Signed in for real: claim a unique handle on the server (used for comments and invites)
  // and keep it, even if sign-in later refreshes the profile.
  const claimed = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.privyId) {
      claimed.current = null;
      return;
    }
    if (claimed.current) {
      if (user.handle !== claimed.current) setUser((u) => (u ? { ...u, handle: claimed.current! } : u));
      return;
    }
    if (!isSignedInSync()) return;
    claimHandle(user.handle).then((h) => {
      if (!h) return;
      claimed.current = h;
      setUser((u) => (u && u.handle !== h ? { ...u, handle: h } : u));
    });
  }, [user?.privyId, user?.handle]);

  // Practice cash on the server too, so it follows you across devices.
  const serverCashLoaded = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.privyId || !isSignedInSync() || serverCashLoaded.current === user.privyId) return;
    const id = user.privyId;
    loadCash().then((c) => {
      serverCashLoaded.current = id;
      if (c !== null) setCash(c);
    });
  }, [user?.privyId]);
  useEffect(() => {
    if (!user?.privyId || serverCashLoaded.current !== user.privyId) return;
    // The server's answer is the real balance (it caps practice top-ups and credits sales at its own value).
    const t = setTimeout(() => {
      void saveCash(cash).then((real) => {
        if (real !== null && Math.abs(real - cash) >= 0.01) setCash(real);
      });
    }, 800);
    return () => clearTimeout(t);
  }, [cash, user?.privyId]);

  // The agent's baselines (after it rebalances), so values here match the server's.
  const alerts = useAlerts();
  useEffect(() => {
    if (!alerts.real) return;
    setTakes((ts) => {
      let changed = false;
      const next = ts.map((t) => {
        const b = alerts.status[t.id]?.baseline;
        if (!b || (t.baseline && t.baseline.at === b.at)) return t;
        changed = true;
        return { ...t, baseline: b };
      });
      return changed ? next : ts;
    });
  }, [alerts.real, alerts.status]);

  // Practice cash is kept per account in this browser, so a reload doesn't wipe it
  // (or the invite bonuses credited to it). Native keeps it for the session only.
  const cashKey = user ? `foresia.cash.${user.privyId ?? user.handle}` : null;
  const cashLoaded = useRef<string | null>(null);
  useEffect(() => {
    cashLoaded.current = null;
    if (!cashKey) return;
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(cashKey) : null;
      if (saved !== null && Number.isFinite(Number(saved))) setCash(Number(saved));
    } catch {
      // Storage blocked: start from what we have.
    }
    cashLoaded.current = cashKey;
  }, [cashKey]);
  useEffect(() => {
    if (!cashKey || cashLoaded.current !== cashKey) return;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(cashKey, String(Math.round(cash * 100) / 100));
    } catch {
      // ignore
    }
  }, [cash, cashKey]);

  const signIn = useCallback((method: SignInMethod, profile?: Profile) => {
    track('sign_in');
    setUser((u) => ({ name: 'Alex', handle: 'alex', ...u, method, ...profile }));
  }, []);

  const signOut = useCallback(() => {
    setUser(null);
    setCash(0);
    setTakes([]);
    setDraft(EMPTY_DRAFT);
  }, []);

  const addMoney = useCallback((amount: number, _method: PayMethod) => {
    // Stub: on-ramp (Apple Pay / card / bank) or deposit lands instantly.
    setCash((c) => c + amount);
  }, []);

  const creditPractice = useCallback((amount: number, note: string) => {
    if (!(amount > 0)) return;
    setCash((c) => c + amount);
    setNotice(note);
  }, []);

  const updateDraft = useCallback((patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), []);
  const resetDraft = useCallback(() => setDraft(EMPTY_DRAFT), []);

  const generate = useCallback(async () => {
    // POST /takes: the AI builds the basket, the rules engine checks it.
    // EXPO_PUBLIC_USE_MOCK_AI=1 skips the API (offline demos).
    const p = process.env.EXPO_PUBLIC_USE_MOCK_AI === '1'
      ? mockGenerate(draft.text, draft.horizon, draft.risk)
      : await createTake(draft.text, draft.horizon, draft.risk, draft.chat);
    // Live prediction markets aren't in the static asset table.
    registerAssets(p.assets);
    setDraft((d) => ({ ...d, portfolio: p, copiedFrom: undefined }));
    return p;
  }, [draft.text, draft.horizon, draft.risk, draft.chat]);

  const copyTake = useCallback((t: Take) => {
    track('back_started');
    setDraft({ ...EMPTY_DRAFT, text: t.text, horizon: t.portfolio.horizon, risk: t.portfolio.risk, portfolio: t.portfolio, copiedFrom: t });
  }, []);

  // Record real prices at the moment a take is made (best effort), then save it.
  const stampEntry = useCallback(async (id: string, holdingIds: string[] = []) => {
    const prices = await fetchPrices(holdingIds.filter((h) => h.startsWith('jp-')));
    if (!prices) return;
    setTakes((ts) => ts.map((t) => {
      if (t.id !== id || t.entry) return t;
      // From here on it's valued on real prices, starting at exactly what was put in.
      const stamped = { ...t, entry: { at: new Date().toISOString(), prices: pickPrices(prices, t) }, marketPct: 0, valueUsd: t.investedUsd, history: [t.investedUsd, t.investedUsd] };
      void saveTake(stamped);
      return stamped;
    }));
  }, []);

  const refreshValues = useCallback(async () => {
    const prices = await fetchPrices(heldPredictionIds(takesRef.current));
    if (!prices) return;
    setTakes((ts) => ts.map((t) => {
      const next = valueOnPrices(t, prices);
      return next ?? t;
    }));
  }, []);

  const invest = useCallback(() => {
    track('call_invested');
    if (!draft.portfolio) throw new Error('No portfolio to invest in');
    const now = new Date();
    const id = `me-${now.getTime()}`;
    // A few days of fake history so the chart has a shape on first view.
    const history = walk(now.getTime() % 997, 14, draft.amount * 0.985, 0.04, 0.008);
    history.push(draft.amount * 1.006);
    const take: Take = {
      id,
      authorHandle: user?.handle ?? 'you',
      authorName: user?.name ?? 'You',
      text: draft.text,
      portfolio: draft.portfolio,
      investedUsd: draft.amount,
      valueUsd: history[history.length - 1],
      createdAt: now.toISOString(),
      resolvesAt: resolveDate(now, draft.portfolio.horizon).toISOString(),
      status: 'live',
      autopilot: draft.autopilot,
      copiedFromId: draft.copiedFrom?.id,
      copies: 0,
      practice: true,
      history,
    };
    setTakes((ts) => [take, ...ts]);
    setCash((c) => c - draft.amount);
    void stampEntry(take.id, take.portfolio.holdings.map((h) => h.assetId));
    // Signed in: save it to your account so it survives reloads and share links work.
    void saveTake(take);
    if (draft.copiedFrom) {
      const src = draft.copiedFrom.id;
      setTrending((ts) => ts.map((t) => (t.id === src ? { ...t, copies: t.copies + 1 } : t)));
      void countCopy(src);
    }
    setDraft(EMPTY_DRAFT);
    const lead = draft.copiedFrom ? `You’re backing @${draft.copiedFrom.authorHandle}.` : 'You’re in.';
    setNotice(`${lead} ${draft.autopilot.enabled ? 'Autopilot is watching your call.' : 'Your call is live.'}`);
    return take;
  }, [draft, user, stampEntry]);

  const quickCopy = useCallback((src: Take): Take | null => {
    track('back_quick');
    const amount = quickCopyUsd;
    if (amount <= 0 || cash < amount) return null;
    const now = new Date();
    const history = walk(now.getTime() % 991, 14, amount * 0.99, 0.03, 0.008);
    history.push(amount);
    const take: Take = {
      id: `me-${now.getTime()}`,
      authorHandle: user?.handle ?? 'you',
      authorName: user?.name ?? 'You',
      text: src.text,
      portfolio: src.portfolio,
      investedUsd: amount,
      valueUsd: amount,
      createdAt: now.toISOString(),
      resolvesAt: resolveDate(now, src.portfolio.horizon).toISOString(),
      status: 'live',
      autopilot: DEFAULT_AUTOPILOT,
      copiedFromId: src.id,
      copies: 0,
      practice: true,
      history,
    };
    setTakes((ts) => [take, ...ts]);
    setCash((c) => c - amount);
    void stampEntry(take.id, take.portfolio.holdings.map((h) => h.assetId));
    setTrending((ts) => ts.map((t) => (t.id === src.id ? { ...t, copies: t.copies + 1 } : t)));
    void saveTake(take);
    void countCopy(src.id);
    setNotice(`Backed @${src.authorHandle} with $${amount}. The agent is on and asks before big moves; change it on the call.`);
    return take;
  }, [quickCopyUsd, cash, user, stampEntry]);

  const addTakeUpdate = useCallback((id: string, text: string) => {
    track('update_posted');
    const clean = text.trim().slice(0, TAKE_UPDATE_MAX);
    if (!clean) return;
    setTakes((ts) => ts.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, updates: [...(t.updates ?? []), { at: new Date().toISOString(), text: clean }] };
      void saveTake(next);
      return next;
    }));
  }, []);

  const setTakeHoldings = useCallback((id: string, holdings: Holding[]) => {
    setTakes((ts) => ts.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, portfolio: { ...t.portfolio, holdings } };
      void saveTake(next);
      return next;
    }));
    setNotice('Done. Your call has the new mix.');
  }, []);

  const setTakeAutopilot = useCallback((id: string, a: AutopilotSettings) => {
    setTakes((ts) => ts.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, autopilot: a };
      // The server runs the agent, so the change has to reach it (Pause, limits).
      void saveTake(next);
      return next;
    }));
  }, []);

  const sellTake = useCallback((id: string) => {
    track('call_sold');
    const t = takes.find((x) => x.id === id);
    if (!t) return;
    setTakes((ts) => ts.filter((x) => x.id !== id));
    setCash((c) => c + t.valueUsd);
    void removeTake(id);
    setNotice(`Sold. $${t.valueUsd.toFixed(2)} is back in your balance.`);
  }, [takes]);

  const totalValue = cash + takes.reduce((s, t) => s + t.valueUsd, 0);

  const value = useMemo<Store>(
    () => ({ user, cash, takes, trending, resolved: RESOLVED, draft, totalValue, signIn, signOut, addMoney, creditPractice, updateDraft, resetDraft, generate, copyTake, invest, setTakeAutopilot, sellTake, notice, clearNotice, following, toggleFollow, watching, toggleWatch, setAutoCopy, remote, cacheTake, loadTakes, quickCopyUsd, setQuickCopyUsd, quickCopy, refreshValues, addTakeUpdate, setTakeHoldings }),
    [user, cash, takes, trending, draft, totalValue, signIn, signOut, addMoney, creditPractice, updateDraft, resetDraft, generate, copyTake, invest, setTakeAutopilot, sellTake, notice, clearNotice, following, toggleFollow, watching, toggleWatch, setAutoCopy, remote, cacheTake, loadTakes, quickCopyUsd, quickCopy, refreshValues, addTakeUpdate, setTakeHoldings],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
