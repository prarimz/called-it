import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { registerAssets, type AutopilotSettings, type Horizon, type Risk, type Take, type TakePortfolio } from '@called-it/shared';
import { DEFAULT_AUTOPILOT, TRENDING, RESOLVED, walk } from '@/lib/mockData';
import { mockGenerate } from '@/lib/mockAi';
import { createTake } from '@/lib/api';
import { resolveDate } from '@/lib/format';

export type SignInMethod = 'apple' | 'google' | 'email';
export type PayMethod = 'applepay' | 'card' | 'bank' | 'usdc';

interface User {
  name: string;
  handle: string;
  method: SignInMethod;
}

export interface Draft {
  text: string;
  horizon: Horizon;
  risk: Risk;
  portfolio?: TakePortfolio;
  copiedFrom?: Take;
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
  signIn: (m: SignInMethod) => void;
  signOut: () => void;
  addMoney: (amount: number, method: PayMethod) => void;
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
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [cash, setCash] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);
  const [trending, setTrending] = useState<Take[]>(TRENDING);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [notice, setNotice] = useState<string | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);

  const signIn = useCallback((method: SignInMethod) => {
    setUser({ name: 'Alex', handle: 'alex', method });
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

  const updateDraft = useCallback((patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), []);
  const resetDraft = useCallback(() => setDraft(EMPTY_DRAFT), []);

  const generate = useCallback(async () => {
    // POST /takes: Claude builds the basket, the rules engine checks it.
    // EXPO_PUBLIC_USE_MOCK_AI=1 skips the API (offline demos).
    const p = process.env.EXPO_PUBLIC_USE_MOCK_AI === '1'
      ? mockGenerate(draft.text, draft.horizon, draft.risk)
      : await createTake(draft.text, draft.horizon, draft.risk);
    // Live prediction markets aren't in the static asset table.
    registerAssets(p.assets);
    setDraft((d) => ({ ...d, portfolio: p, copiedFrom: undefined }));
    return p;
  }, [draft.text, draft.horizon, draft.risk]);

  const copyTake = useCallback((t: Take) => {
    setDraft({ ...EMPTY_DRAFT, text: t.text, horizon: t.portfolio.horizon, risk: t.portfolio.risk, portfolio: t.portfolio, copiedFrom: t });
  }, []);

  const invest = useCallback(() => {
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
      history,
    };
    setTakes((ts) => [take, ...ts]);
    setCash((c) => c - draft.amount);
    if (draft.copiedFrom) {
      const src = draft.copiedFrom.id;
      setTrending((ts) => ts.map((t) => (t.id === src ? { ...t, copies: t.copies + 1 } : t)));
    }
    setDraft(EMPTY_DRAFT);
    const lead = draft.copiedFrom ? `You copied @${draft.copiedFrom.authorHandle}.` : 'You’re in.';
    setNotice(`${lead} ${draft.autopilot.enabled ? 'Autopilot is watching your take.' : 'Your take is live.'}`);
    return take;
  }, [draft, user]);

  const setTakeAutopilot = useCallback((id: string, a: AutopilotSettings) => {
    setTakes((ts) => ts.map((t) => (t.id === id ? { ...t, autopilot: a } : t)));
  }, []);

  const sellTake = useCallback((id: string) => {
    const t = takes.find((x) => x.id === id);
    if (!t) return;
    setTakes((ts) => ts.filter((x) => x.id !== id));
    setCash((c) => c + t.valueUsd);
    setNotice(`Sold. $${t.valueUsd.toFixed(2)} is back in your balance.`);
  }, [takes]);

  const totalValue = cash + takes.reduce((s, t) => s + t.valueUsd, 0);

  const value = useMemo<Store>(
    () => ({ user, cash, takes, trending, resolved: RESOLVED, draft, totalValue, signIn, signOut, addMoney, updateDraft, resetDraft, generate, copyTake, invest, setTakeAutopilot, sellTake, notice, clearNotice }),
    [user, cash, takes, trending, draft, totalValue, signIn, signOut, addMoney, updateDraft, resetDraft, generate, copyTake, invest, setTakeAutopilot, sellTake, notice, clearNotice],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
