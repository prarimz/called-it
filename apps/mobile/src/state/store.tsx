import { assetById, holdingCost } from '@called-it/shared';
import { getPrefs } from '@/lib/prefs';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { registerAssets, TAKE_UPDATE_MAX, type AutopilotSettings, type Holding, type Horizon, type Risk, type Take, type TakeEvent, type TakePortfolio } from '@called-it/shared';
import { DEFAULT_AUTOPILOT, PAST, TRENDING, RESOLVED } from '@/lib/mockData';
import { DEMO_CONTENT } from '@/lib/demo';
import { headline, mockGenerate } from '@/lib/mockAi';
import { createTake } from '@/lib/api';
import { claimHandle, countCopy, isSignedInSync, loadFeed, moneyApi, saveTake } from '@/lib/sync';
import { MoneySync, planSale, type Patch } from '@/lib/moneySync';
import { useAlerts } from '@/lib/alerts';
import { track } from '@/lib/telemetry';
import { fetchPrices, heldPredictionIds, pickPrices, valueOnPrices } from '@/lib/prices';
import { resolveDate, usd } from '@/lib/format';
import { SAMPLE_ENTRIES } from '@/lib/perf';
import { currentWeight } from '@/lib/allocation';
import { setAvatarAura } from '@/components/ui';
import { seen as tourSeen } from '@/components/FirstRunTour';
import { cashNow, DOUBLE_DOWN_TAG, payoutsDue, type CashEntry } from '@/lib/ledger';
import { payoutAccount, sourceLabel, type FundingSource } from '@/lib/funding';
import { demoAccount } from '@/lib/demoAccount';
import { markAlertsSeen } from '@/lib/alerts';
import { NO_AUTO_BACK, type Follow } from '@/lib/social';

export type SignInMethod = 'apple' | 'google' | 'email';
interface User {
  name: string;
  handle: string;
  method: SignInMethod;
  /** Set when signed in with a real account (Privy on web). */
  email?: string;
  /** The user's Solana account address, created at sign-in. */
  wallet?: string;
  privyId?: string;
  /** A line about you, shown on your profile. */
  bio?: string;
  /** Your aura (0–7, see lib/aura.ts), once picked. Stored as `tone` for older saves. */
  tone?: number;
  /** Topics you make calls about (keys from lib/topics), up to 4, once picked. */
  topics?: string[];
}

export type Profile = Partial<Pick<User, 'name' | 'handle' | 'email' | 'wallet' | 'privyId' | 'bio' | 'tone' | 'topics'>>;

export interface Draft {
  text: string;
  horizon: Horizon;
  risk: Risk;
  portfolio?: TakePortfolio;
  copiedFrom?: Take;
  /** The clarifying question asked before building, and the answer picked. */
  chat?: { question: string; answer: string };
  /** The end the call's words name ("eighteen months"); null once you pick an end yourself. */
  endsAt?: string | null;
  amount: number;
  autopilot: AutopilotSettings;
}

const EMPTY_DRAFT: Draft = { text: '', horizon: '1yr', risk: 'Balanced', amount: 100, autopilot: DEFAULT_AUTOPILOT };
/** A blank draft with your usual end and risk (Settings → New calls). */
const freshDraft = (): Draft => ({ ...EMPTY_DRAFT, horizon: getPrefs().horizon, risk: getPrefs().risk });

interface Store {
  user: User | null;
  /** Cash to invest: deposits, less what's in your calls, plus what settled calls and sales paid back (lib/ledger). */
  cash: number;
  /** Every deposit and sale, oldest first. Balance history and returns are rebuilt from it. */
  ledger: CashEntry[];
  /** False until a real account's saved calls have loaded; true right away for mock sign-in. */
  takesLoaded: boolean;
  takes: Take[];
  trending: Take[];
  resolved: Take[];
  draft: Draft;
  totalValue: number;
  /** `fresh` opens a brand-new account; demo builds otherwise sign in to the sample account. */
  signIn: (m: SignInMethod, profile?: Profile, opts?: { fresh?: boolean }) => void;
  /** Demo builds: swap the sample account for a brand-new one (Settings → Start fresh). */
  startFresh: () => void;
  /** Change your name, handle or bio (this device only until the API stores profiles). */
  updateProfile: (p: Pick<Profile, 'name' | 'handle' | 'bio' | 'tone' | 'topics'>) => void;
  signOut: () => void;
  /** Money in from a funding source (lib/funding). */
  addMoney: (amount: number, source: FundingSource) => void;
  /** Money out of cash to your bank account. */
  withdraw: (amount: number) => void;
  /** A bonus into cash (e.g. a friend joined through your link), with a toast. */
  creditBonus: (amount: number, note: string) => void;
  updateDraft: (patch: Partial<Draft>) => void;
  resetDraft: () => void;
  generate: () => Promise<TakePortfolio>;
  copyTake: (t: Take) => void;
  invest: () => Take;
  setTakeAutopilot: (id: string, a: AutopilotSettings) => void;
  /** Mock sell: the take's current value goes back to cash. Step 4 does it for real. */
  /** Sell `amount` of a live call; all of it ends the call (it stays in your record as Sold). */
  sellTake: (id: string, amount: number) => void;
  /** One-shot message for Home to show, e.g. after investing. */
  notice: string | null;
  clearNotice: () => void;
  /** Quick copy: Believe backs a take instantly with this many dollars (0 = off). */
  quickCopyUsd: number;
  setQuickCopyUsd: (usd: number) => void;
  /** Back someone's take right away with the quick-copy amount. Null if quick copy is off or cash is short. */
  quickCopy: (t: Take) => Take | null;
  /** Makers you follow, by handle, with their auto-back settings. Mock until the backend. */
  following: Record<string, Follow>;
  /** Takes fetched from the server (other people's share links). */
  remote: Record<string, Take>;
  cacheTake: (t: Take) => void;
  /** Merge in the takes saved on your account (after sign-in); null if loading failed. */
  loadTakes: (ts: Take[] | null) => void;
  /** Re-price takes made with real entry prices, and how the market did since. */
  refreshValues: () => Promise<void>;
  /** Store a take's latest check (and save it). */
  /** Post a short update on one of your own calls. */
  addTakeUpdate: (id: string, text: string) => void;
  /** Apply a basket change you approved (from Ask the agent). */
  /** A change you asked the agent for; `said` is its History line. */
  /** `why` labels the move in the timeline: you asked the agent (default), or you approved its idea. */
  setTakeHoldings: (id: string, holdings: Holding[], prices: Record<string, number>, said?: string, why?: string) => void;
  toggleFollow: (handle: string) => void;
  /** Calls you follow without backing, by id. Kept on this device. */
  watching: Record<string, Watched>;
  /** Markets you watch, by asset id. Kept on this device. */
  watchingAssets: Record<string, Watched>;
  toggleWatchAsset: (id: string) => void;
  toggleWatch: (id: string) => void;
  doubtTake: (src: Take, amount: number) => Take | null;
  /** Auto-back a maker's new calls with `usd` each, up to `monthlyCapUsd` a month (null: no limit); 0 turns it off. */
  setAutoCopy: (handle: string, usd: number, monthlyCapUsd?: number | null) => void;
  /**
   * Double down: put more into one of your live calls (not a doubt). Same holdings and
   * weights; the new money buys at today's prices, so entry prices become the average.
   * Local only until the API has an invest endpoint. False if it can't be done.
   */
  doubleDown: (id: string, amount: number, prices?: Record<string, number>) => boolean;
  /** Things you did on this device that the server doesn't log yet (double downs). */
  localEvents: TakeEvent[];
  /** Settled calls whose result you've already seen on Home. Kept on this device. */
  seenSettled: Record<string, Watched>;
  markSettledSeen: (id: string) => void;
}

const Ctx = createContext<Store | null>(null);
// Recent settled calls first; the makers' older record after, so lists that show a few stay recent.
const SETTLED: Take[] = DEMO_CONTENT ? [...RESOLVED, ...PAST] : [];

const WATCH_KEY = 'foresia.watching';
const SEEN_SETTLED_KEY = 'foresia.seenSettled';
// Web only for now: localStorage can be missing or throw (private mode, blocked storage).
const WATCH_ASSETS_KEY = 'foresia.watchingAssets';
/**
 * When you started watching, and where it stood then: a call's % change, or an asset's price.
 * Older saves were a plain list of ids; those load with no mark (and today's date).
 */
export type Watched = { at: string; mark?: number };
function loadWatching(key = WATCH_KEY): Record<string, Watched> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    const v: unknown = raw ? JSON.parse(raw) : [];
    const now = new Date().toISOString();
    if (Array.isArray(v)) return Object.fromEntries(v.filter((x): x is string => typeof x === 'string').map((x) => [x, { at: now }]));
    if (!v || typeof v !== 'object') return {};
    const out: Record<string, Watched> = {};
    for (const [id, w] of Object.entries(v as Record<string, unknown>)) {
      const o = (w ?? {}) as { at?: unknown; mark?: unknown };
      out[id] = { at: typeof o.at === 'string' ? o.at : now, ...(typeof o.mark === 'number' && Number.isFinite(o.mark) ? { mark: o.mark } : {}) };
    }
    return out;
  } catch {
    return {};
  }
}
function saveWatching(w: Record<string, Watched>, key = WATCH_KEY) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(w));
  } catch {
    // Not persisted; still works for this session.
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  // Your picked avatar shows wherever your handle does (set before anything below draws it).
  if (user) setAvatarAura(user.handle, user.tone);
  // The server keeps no balance yet: the ledger holds deposits and sales on this device (lost on
  // reload until there's an account ledger), and cash is worked out from it and your calls.
  const [ledger, setLedger] = useState<CashEntry[]>([]);
  const [takesLoaded, setTakesLoaded] = useState(false);
  const [takes, setTakes] = useState<Take[]>([]);
  // Latest takes for callbacks that shouldn't re-create on every change.
  const takesRef = useRef(takes);
  takesRef.current = takes;
  const cash = cashNow(takes, ledger);
  // Backer earnings land in cash on the 1st of each month.
  // (Signed-in accounts: the server pays them, see the money sync below.)
  useEffect(() => {
    if (user?.privyId) return;
    const due = payoutsDue(takes, ledger);
    if (due.length) setLedger((l) => [...l, ...payoutsDue(takes, l)]);
  }, [takes, ledger, user?.privyId]);
  // Sample calls only in demo builds; the real app shows only calls that exist.
  const [trending, setTrending] = useState<Take[]>(DEMO_CONTENT ? TRENDING : []);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [notice, setNotice] = useState<string | null>(null);
  const [remote, setRemote] = useState<Record<string, Take>>({});
  const [quickCopyUsd, setQuickCopyUsd] = useState(0);
  // Every call the app knows, for marking where a call stood when you started watching it.
  const knownRef = useRef<Take[]>([]);
  knownRef.current = [...trending, ...SETTLED, ...Object.values(remote)];
  const cacheTake = useCallback((t: Take) => {
    registerAssets(t.portfolio.assets);
    setRemote((r) => ({ ...r, [t.id]: t }));
  }, []);
  const loadTakes = useCallback((ts: Take[] | null) => {
    // Failed loads still count as loaded, so sign-in never waits forever.
    setTakesLoaded(true);
    if (!ts) return;
    for (const t of ts) registerAssets(t.portfolio.assets);
    setTakes((mine) => {
      // Keep anything made locally that the server doesn't have yet.
      const ids = new Set(ts.map((t) => t.id));
      return [...ts, ...mine.filter((t) => !ids.has(t.id))];
    });
  }, []);
  // New accounts follow nobody: "From people you follow" should only show people you chose.
  const [following, setFollowing] = useState<Record<string, Follow>>({});
  const toggleFollow = useCallback((handle: string) => {
    setFollowing((f) => {
      const next = { ...f };
      if (next[handle]) delete next[handle];
      else next[handle] = NO_AUTO_BACK;
      return next;
    });
  }, []);
  const [watching, setWatching] = useState<Record<string, Watched>>(() => loadWatching());
  const toggleWatch = useCallback((id: string) => {
    setWatching((w) => {
      const next = { ...w };
      if (next[id]) delete next[id];
      else {
        const t = knownRef.current.find((x) => x.id === id);
        next[id] = { at: new Date().toISOString(), ...(t && t.investedUsd > 0 ? { mark: (t.valueUsd / t.investedUsd - 1) * 100 } : {}) };
      }
      saveWatching(next);
      return next;
    });
  }, []);
  const [watchingAssets, setWatchingAssets] = useState<Record<string, Watched>>(() => loadWatching(WATCH_ASSETS_KEY));
  const toggleWatchAsset = useCallback((id: string) => {
    setWatchingAssets((w) => {
      const next = { ...w };
      if (next[id]) delete next[id];
      else {
        const p = assetById(id)?.price;
        next[id] = { at: new Date().toISOString(), ...(p ? { mark: p } : {}) };
      }
      saveWatching(next, WATCH_ASSETS_KEY);
      return next;
    });
  }, []);
  const [seenSettled, setSeenSettled] = useState<Record<string, Watched>>(() => loadWatching(SEEN_SETTLED_KEY));
  const markSettledSeen = useCallback((id: string) => {
    setSeenSettled((w) => {
      const next = { ...w, [id]: { at: new Date().toISOString() } };
      saveWatching(next, SEEN_SETTLED_KEY);
      return next;
    });
  }, []);
  const [localEvents, setLocalEvents] = useState<TakeEvent[]>([]);
  const setAutoCopy = useCallback((handle: string, autoCopyUsd: number, monthlyCapUsd: number | null = null) => {
    setFollowing((f) => ({ ...f, [handle]: { autoCopyUsd, monthlyCapUsd } }));
  }, []);
  const clearNotice = useCallback(() => setNotice(null), []);

  // Real calls from other people show in Explore and Home. Demo builds keep to their sample calls.
  useEffect(() => {
    if (DEMO_CONTENT) return;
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

  // Signed-in accounts: the server holds the real balance and calls. Each money action below
  // sends one request and takes the server's answer, undoing itself if refused or unanswered
  // (lib/moneySync). Demo and signed-out accounts keep to the ledger on this device.
  const [syncTick, setSyncTick] = useState(0);
  const syncRef = useRef<MoneySync | null>(null);
  const sync = useMemo(() => {
    if (!user?.privyId) return null;
    const s: MoneySync = new MoneySync(
      moneyApi,
      (p: Patch) => {
        // Answers for an account you've since left are dropped.
        if (syncRef.current !== s) return;
        if (p.takes) setTakes(p.takes);
        if (p.ledger) setLedger(p.ledger);
        if (p.events) setLocalEvents(p.events);
        if (p.notice) setNotice(p.notice);
      },
      () => setSyncTick((n) => n + 1),
    );
    return s;
  }, [user?.privyId]);
  syncRef.current = sync;
  // Start from the server's balance once the account's calls have loaded.
  const syncOpened = useRef<MoneySync | null>(null);
  useEffect(() => {
    if (!sync || !takesLoaded || syncOpened.current === sync) return;
    syncOpened.current = sync;
    void sync.open();
  }, [sync, takesLoaded]);
  // Once no request is waiting, write down any gap to the server's balance: a correction,
  // never a deposit, so net deposits and the return stay true.
  useEffect(() => {
    const e = sync?.reconcile(takes, ledger);
    if (!e) return;
    // Only onto the ledger it was worked out from; if that moved on, this runs again for the new one.
    setLedger((l) => {
      if (l !== ledger) return l;
      const i = l.findIndex((x) => x.at > e.at);
      return i < 0 ? [...l, e] : [...l.slice(0, i), e, ...l.slice(i)];
    });
  }, [sync, syncTick, takes, ledger]);
  // Backer earnings are paid by the server; calls that reached their end are settled there.
  useEffect(() => {
    if (!sync) return;
    for (const e of payoutsDue(takes, ledger)) if (e.kind === 'earnings') void sync.earnings(e);
    const now = Date.now();
    for (const t of takes) if (t.status === 'live' && Date.parse(t.resolvesAt) <= now) void sync.settle(t);
  }, [sync, takes, ledger]);

  /** A brand-new account: $0 and nothing else. */
  const fresh = useCallback(() => {
    setTakes([]);
    setLedger([]);
    setLocalEvents([]);
    setFollowing({});
    setWatching({});
    saveWatching({});
    setWatchingAssets({});
    saveWatching({}, WATCH_ASSETS_KEY);
  }, []);

  const signIn = useCallback((method: SignInMethod, profile?: Profile, opts?: { fresh?: boolean }) => {
    track('sign_in');
    const me = { name: profile?.name ?? 'Alex', handle: profile?.handle ?? 'alex' };
    setUser((u) => ({ ...me, ...u, method, ...profile }));
    // Real accounts load their calls from the server; everything else is ready now.
    if (profile?.privyId) {
      setLedger([]);
      return;
    }
    setTakesLoaded(true);
    if (!DEMO_CONTENT || opts?.fresh) return fresh();
    // Demo builds sign in to an account that's been in use for months.
    const demo = demoAccount(me);
    setUser((u) => (u ? { ...u, bio: u.bio ?? demo.bio } : u));
    setTakes(demo.takes);
    setLedger(demo.ledger);
    // The demo's owner last opened Activity three days ago, so what came since shows as new.
    markAlertsSeen(new Date(Date.now() - 3 * 86_400_000).toISOString());
    setLocalEvents(demo.events);
    setFollowing(demo.following);
    setWatching(demo.watching);
    setWatchingAssets(demo.watchingAssets);
  }, [fresh]);

  const updateProfile = useCallback((p: Pick<Profile, 'name' | 'handle' | 'bio' | 'tone' | 'topics'>) => {
    const old = user?.handle;
    setUser((u) => (u ? { ...u, ...p } : u));
    // Your own calls and backs carry your name; doubts carry the maker's.
    setTakes((ts) => ts.map((t) => (t.authorHandle === old && t.side !== 'short' ? { ...t, authorHandle: p.handle ?? t.authorHandle, authorName: p.name ?? t.authorName } : t)));
  }, [user?.handle]);

  const startFresh = useCallback(() => {
    fresh();
    setUser((u) => (u ? { ...u, bio: undefined } : u));
    // The tour's first step already says this; only toast it when the tour won't open.
    if (tourSeen()) setNotice('You’re starting fresh with a new account.');
  }, [fresh]);

  const signOut = useCallback(() => {
    setUser(null);
    setLedger([]);
    setTakesLoaded(false);
    setTakes([]);
    setLocalEvents([]);
    setDraft(freshDraft());
  }, []);

  const addMoney = useCallback((amount: number, source: FundingSource) => {
    // The preview's rails land a deposit at once (lib/funding).
    if (!(amount > 0)) return;
    const at = new Date().toISOString();
    const e: Extract<CashEntry, { kind: 'deposit' }> = { id: `dep-${at}`, at, kind: 'deposit', amount, method: source.kind, from: sourceLabel(source) };
    if (sync) void sync.deposit(e);
    else setLedger((l) => [...l, e]);
  }, [sync]);

  const withdraw = useCallback((amount: number) => {
    const to = payoutAccount();
    if (!(amount > 0) || !to) return;
    const at = new Date().toISOString();
    const e: Extract<CashEntry, { kind: 'withdrawal' }> = { id: `wd-${at}`, at, kind: 'withdrawal', amount, to: sourceLabel(to) };
    if (sync) void sync.withdraw(e);
    else setLedger((l) => [...l, e]);
  }, [sync]);

  const creditBonus = useCallback((amount: number, note: string) => {
    if (!(amount > 0)) return;
    const at = new Date().toISOString();
    const e: Extract<CashEntry, { kind: 'deposit' }> = { id: `bonus-${at}`, at, kind: 'deposit', amount, method: 'bonus' };
    setNotice(note);
    if (sync) void sync.deposit(e);
    else setLedger((l) => [...l, e]);
  }, [sync]);

  const updateDraft = useCallback((patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), []);
  // New calls start from your saved defaults (Settings → New calls).
  const resetDraft = useCallback(() => setDraft(freshDraft()), []);

  const generate = useCallback(async () => {
    // POST /takes: the AI builds the basket, the rules engine checks it.
    // EXPO_PUBLIC_USE_MOCK_AI=1 skips the API (offline demos).
    // The mock waits a few seconds, like the real build, so the building steps show in demos.
    const p = process.env.EXPO_PUBLIC_USE_MOCK_AI === '1'
      ? await new Promise<TakePortfolio>((done) => setTimeout(() => done(mockGenerate(draft.text, draft.horizon, draft.risk, draft.endsAt ? (Date.parse(draft.endsAt) - Date.now()) / (30.44 * 86_400_000) : undefined)), 5000))
      : await createTake(draft.text, draft.horizon, draft.risk, draft.chat);
    // Live prediction markets aren't in the static asset table.
    registerAssets(p.assets);
    // Never hand back a name someone else's call already has: it would look copied.
    const taken = new Set([...trending, ...SETTLED].map((t) => (t.portfolio.title ?? '').toLowerCase()));
    const named = p.title && taken.has(p.title.toLowerCase()) ? { ...p, title: headline(draft.text) } : p;
    setDraft((d) => ({ ...d, portfolio: named, copiedFrom: undefined }));
    return named;
  }, [draft.text, draft.horizon, draft.risk, draft.chat, trending]);

  const copyTake = useCallback((t: Take) => {
    track('back_started');
    // A back buys what the call holds today (its current weights, not its starting ones), so the two stay in step.
    const now = t.portfolio.holdings.map((h) => Math.round(currentWeight(t, h.assetId, null)));
    const big = now.indexOf(Math.max(...now));
    now[big] += 100 - now.reduce((x, y) => x + y, 0);
    const portfolio = t.valueUsd > 0 ? { ...t.portfolio, holdings: t.portfolio.holdings.map((h, i) => ({ ...h, weight: now[i] })) } : t.portfolio;
    setDraft({ ...EMPTY_DRAFT, text: t.text, horizon: t.portfolio.horizon, risk: t.portfolio.risk, portfolio, copiedFrom: t });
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
      // Sample calls are valued on the sample price table, never on live prices.
      if (SAMPLE_ENTRIES.has(t.id)) return t;
      const next = valueOnPrices(t, prices);
      return next ?? t;
    }));
  }, []);

  const invest = useCallback(() => {
    track('call_invested');
    if (!draft.portfolio) throw new Error('No portfolio to invest in');
    const now = new Date();
    const id = `me-${now.getTime()}`;
    // Starts flat at what was put in; only real prices move it (no invented history).
    const history = [draft.amount, draft.amount];
    const take: Take = {
      id,
      authorHandle: user?.handle ?? 'you',
      authorName: user?.name ?? 'You',
      text: draft.text,
      portfolio: draft.portfolio,
      investedUsd: draft.amount,
      valueUsd: draft.amount,
      createdAt: now.toISOString(),
      // A back ends when the call it backs ends.
      resolvesAt: draft.copiedFrom?.resolvesAt ?? (draft.endsAt || resolveDate(now, draft.portfolio.horizon).toISOString()),
      status: 'live',
      autopilot: draft.autopilot,
      copiedFromId: draft.copiedFrom?.id,
      copies: 0,
      practice: true,
      history,
    };
    setTakes((ts) => [take, ...ts]);
    // Signed in: save it to your account (the server takes its money, or refuses and it's undone).
    if (sync) void sync.newCall(take, () => void stampEntry(take.id, take.portfolio.holdings.map((h) => h.assetId)));
    else {
      void stampEntry(take.id, take.portfolio.holdings.map((h) => h.assetId));
      void saveTake(take);
    }
    if (draft.copiedFrom) {
      const src = draft.copiedFrom.id;
      setTrending((ts) => ts.map((t) => (t.id === src ? { ...t, copies: t.copies + 1 } : t)));
      void countCopy(src);
    }
    setDraft(freshDraft());
    const lead = draft.copiedFrom ? `You’re backing @${draft.copiedFrom.authorHandle}.` : 'You’re in.';
    setNotice(`${lead} ${draft.autopilot.enabled ? 'Autopilot is watching your call.' : 'Your call is live.'}`);
    return take;
  }, [draft, user, stampEntry, sync]);

  const quickCopy = useCallback((src: Take): Take | null => {
    track('back_quick');
    const amount = quickCopyUsd;
    if (amount <= 0 || cash < amount) return null;
    const now = new Date();
    // Flat at the amount backed until real prices move it.
    const history = [amount, amount];
    const take: Take = {
      id: `me-${now.getTime()}`,
      authorHandle: user?.handle ?? 'you',
      authorName: user?.name ?? 'You',
      text: src.text,
      portfolio: src.portfolio,
      investedUsd: amount,
      valueUsd: amount,
      createdAt: now.toISOString(),
      resolvesAt: src.resolvesAt,
      status: 'live',
      autopilot: DEFAULT_AUTOPILOT,
      copiedFromId: src.id,
      copies: 0,
      practice: true,
      history,
    };
    setTakes((ts) => [take, ...ts]);
    setTrending((ts) => ts.map((t) => (t.id === src.id ? { ...t, copies: t.copies + 1 } : t)));
    if (sync) void sync.newCall(take, () => void stampEntry(take.id, take.portfolio.holdings.map((h) => h.assetId)));
    else {
      void stampEntry(take.id, take.portfolio.holdings.map((h) => h.assetId));
      void saveTake(take);
    }
    void countCopy(src.id);
    setNotice(`Backed @${src.authorHandle} with ${usd(amount, { cents: false })}`);
    return take;
  }, [quickCopyUsd, cash, user, stampEntry, sync]);

  /** Doubt a call: put money against it. It gains when the call's portfolio falls. */
  const doubtTake = useCallback((src: Take, amount: number): Take | null => {
    if (amount <= 0 || cash < amount) return null;
    const now = new Date();
    const take: Take = {
      id: `me-${now.getTime()}`,
      authorHandle: src.authorHandle,
      authorName: src.authorName,
      text: src.text,
      portfolio: src.portfolio,
      investedUsd: amount,
      valueUsd: amount,
      createdAt: now.toISOString(),
      resolvesAt: src.resolvesAt,
      status: 'live',
      // The agent manages calls you believe in; a doubt just rides against it.
      autopilot: { ...DEFAULT_AUTOPILOT, enabled: false },
      copiedFromId: src.id,
      side: 'short',
      copies: 0,
      practice: true,
      history: [amount, amount],
    };
    setTakes((ts) => [take, ...ts]);
    if (sync) void sync.newCall(take, () => void stampEntry(take.id, take.portfolio.holdings.map((h) => h.assetId)));
    else {
      void stampEntry(take.id, take.portfolio.holdings.map((h) => h.assetId));
      void saveTake(take);
    }
    setNotice(`You’re doubting @${src.authorHandle} with ${usd(amount, { cents: false })}`);
    return take;
  }, [cash, stampEntry, sync]);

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

  const setTakeHoldings = useCallback((id: string, holdings: Holding[], prices: Record<string, number>, said?: string, why = 'You asked the agent') => {
    const before = takesRef.current.find((t) => t.id === id)?.portfolio.holdings;
    const at = new Date().toISOString();
    if (before) setLocalEvents((es) => [{ id: `${id}-ask-${at}`, takeId: id, at, type: 'rebalance.executed', proposalId: `ask-${at}`, from: before, to: holdings, slippageBps: 0, why, ...(said && { said }) }, ...es]);
    setTakes((ts) => ts.map((t) => {
      if (t.id !== id) return t;
      // Anything new is bought at today's price: that's its entry.
      const added = holdings.filter((h) => t.entry && !(h.assetId in t.entry.prices) && prices[h.assetId]);
      const entry = t.entry && added.length ? { ...t.entry, prices: { ...t.entry.prices, ...Object.fromEntries(added.map((h) => [h.assetId, prices[h.assetId]])) } } : t.entry;
      // The trade sets each holding to exactly its new weight of what the call is worth now.
      const traded = holdings.map((h) => {
        const p0 = entry?.prices[h.assetId];
        const p1 = prices[h.assetId];
        const worth = (h.weight / 100) * t.valueUsd;
        return { ...h, basis: h.assetId !== 'usd' && p0 && p1 ? worth * (p0 / p1) : worth };
      });
      const next = { ...t, entry, portfolio: { ...t.portfolio, holdings: entry ? traded : holdings } };
      void saveTake(next);
      return next;
    }));
    setNotice('Done. Your call has the new mix.');
  }, []);

  const doubleDown = useCallback((id: string, amount: number, prices?: Record<string, number>) => {
    const t = takesRef.current.find((x) => x.id === id);
    if (!t || t.status !== 'live' || t.side === 'short' || !(amount > 0) || amount > cash + 0.005) return false;
    const old = t.investedUsd;
    const scale = (old + amount) / old;
    // New money buys at today's prices: each holding's entry becomes the average price paid.
    let entry = t.entry;
    if (entry && prices) {
      const next = { ...entry.prices };
      for (const h of t.portfolio.holdings) {
        const p0 = entry.prices[h.assetId];
        const p1 = prices[h.assetId];
        // Average price paid: what it cost so far plus its share of the new money, over the units held.
        const cost = holdingCost(h, old);
        const add = (h.weight / 100) * amount;
        if (p0 && p1) next[h.assetId] = (cost + add) / (cost / p0 + add / p1);
      }
      entry = { ...entry, prices: next };
    }
    const valueUsd = t.valueUsd + amount;
    // The past is scaled to the new size, so the chart's % since called stays true.
    const history = [...t.history.slice(0, -1).map((v) => v * scale), valueUsd];
    const holdings = t.portfolio.holdings.map((h) => (h.basis === undefined ? h : { ...h, basis: h.basis + (h.weight / 100) * amount }));
    const next: Take = { ...t, investedUsd: old + amount, valueUsd, history, entry, portfolio: { ...t.portfolio, holdings } };
    setTakes((ts) => ts.map((x) => (x.id === id ? next : x)));
    const at = new Date().toISOString();
    const eventId = `${id}${DOUBLE_DOWN_TAG}${at}`;
    // Signed in: the server takes the money (or refuses, and this is undone).
    if (sync) void sync.doubleDown(t, eventId, amount);
    else void saveTake(next);
    setLocalEvents((es) => [{ id: eventId, takeId: id, at, type: 'take.invested', amountUsd: amount, holdings: t.portfolio.holdings }, ...es]);
    setNotice(`Doubled down: ${usd(amount, { cents: false })} more in ${t.portfolio.title ?? 'your call'}.`);
    return true;
  }, [cash, sync]);

  // Dev only, demo builds: window.__foresiaSeed() adds one settled call and one that ends in
  // five days, so the payoff card, Settles soon and the recap can be checked without waiting.
  useEffect(() => {
    if (!__DEV__ || !DEMO_CONTENT || typeof window === 'undefined') return;
    (window as unknown as { __foresiaSeed?: () => void }).__foresiaSeed = () => {
      const DAY = 86_400_000;
      const me = { authorHandle: user?.handle ?? 'you', authorName: user?.name ?? 'You' };
      const settled = RESOLVED[0];
      const soon = TRENDING[0];
      SAMPLE_ENTRIES.set('me-soon', SAMPLE_ENTRIES.get(soon.id)!);
      SAMPLE_ENTRIES.set('me-settled', SAMPLE_ENTRIES.get(settled.id)!);
      setTakes((ts) => [
        { ...soon, ...me, id: 'me-soon', copies: 41, portfolio: { ...soon.portfolio, title: 'Nuclear Renaissance' }, createdAt: new Date(Date.now() - 360 * DAY).toISOString(), resolvesAt: new Date(Date.now() + 5 * DAY).toISOString() },
        { ...settled, ...me, id: 'me-settled', copies: 23 },
        ...ts.filter((t) => t.id !== 'me-soon' && t.id !== 'me-settled'),
      ]);
      // The seeded calls come with their own money (a deposit on the older one's day), so cash doesn't go below zero.
      const at = new Date(Math.min(Date.parse(settled.createdAt), Date.now() - 360 * DAY)).toISOString();
      setLedger((l) => [...l.filter((e) => e.id !== 'dep-seed'), { id: 'dep-seed', at, kind: 'deposit', amount: soon.investedUsd + settled.investedUsd, method: 'bank', from: sourceLabel(payoutAccount()!) }]);
    };
  }, [user]);

  const setTakeAutopilot = useCallback((id: string, a: AutopilotSettings) => {
    setTakes((ts) => ts.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, autopilot: a };
      // The server runs the agent, so the change has to reach it (Pause, limits).
      void saveTake(next);
      return next;
    }));
  }, []);

  const sellTake = useCallback((id: string, amount: number) => {
    const t = takesRef.current.find((x) => x.id === id);
    if (!t || t.status !== 'live' || !(amount > 0)) return;
    track('call_sold');
    const at = new Date().toISOString();
    // Within a cent of the whole value is all of it: the call stays in your record, ended at the
    // sale for what it paid. Part of it: the sold slice is its own position that ended now; the
    // rest stays live, smaller (lib/moneySync planSale).
    const plan = planSale(t, amount, localEvents, at);
    setTakes((ts) => ts.map((x) => (x.id === id ? plan.take : x)));
    if (plan.sale) {
      setLocalEvents(plan.events);
      setLedger((l) => [...l, plan.sale!]);
    }
    // Signed in: the server sells at its own price, and the sale records what it paid.
    if (sync) void sync.sell(t, plan, localEvents, at);
    else void saveTake(plan.take);
    setNotice(plan.all ? `Sold for ${usd(t.valueUsd, { cents: true })}. It’s in your cash.` : `Sold ${usd(amount, { cents: true })}. It’s in your cash; the rest stays invested.`);
  }, [localEvents, sync]);

  const totalValue = cash + takes.reduce((s, t) => s + (t.status === 'live' ? t.valueUsd : 0), 0);

  const value = useMemo<Store>(
    () => ({ user, cash, ledger, takesLoaded, takes, trending, resolved: SETTLED, draft, totalValue, signIn, startFresh, updateProfile, signOut, addMoney, withdraw, creditBonus, updateDraft, resetDraft, generate, copyTake, invest, setTakeAutopilot, sellTake, notice, clearNotice, following, toggleFollow, watching, toggleWatch, doubtTake, watchingAssets, toggleWatchAsset, setAutoCopy, remote, cacheTake, loadTakes, quickCopyUsd, setQuickCopyUsd, quickCopy, refreshValues, addTakeUpdate, setTakeHoldings, doubleDown, localEvents, seenSettled, markSettledSeen }),
    [user, cash, ledger, takesLoaded, takes, trending, draft, totalValue, signIn, startFresh, updateProfile, signOut, addMoney, withdraw, creditBonus, updateDraft, resetDraft, generate, copyTake, invest, setTakeAutopilot, sellTake, notice, clearNotice, following, toggleFollow, watching, toggleWatch, doubtTake, watchingAssets, toggleWatchAsset, setAutoCopy, remote, cacheTake, loadTakes, quickCopyUsd, quickCopy, refreshValues, addTakeUpdate, setTakeHoldings, doubleDown, localEvents, seenSettled, markSettledSeen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
