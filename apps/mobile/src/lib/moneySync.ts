import type { Take, TakeEvent } from '@called-it/shared';
import { cashNow, DOUBLE_DOWN_TAG, keepShare, openedAt, soldSlice, topUps, type CashEntry } from './ledger';

/**
 * Money on a signed-in account. The server holds the real balance and the calls; the ledger
 * on this device is the history that explains them. Each money action changes the ledger at
 * once, sends one request (apps/api/src/money.ts), and takes the server's answer:
 *
 *   - done: the server's numbers win (what a deposit really added, what a sale really paid);
 *   - refused (not enough cash, call gone): the action is undone and you're told why;
 *   - no answer (offline, server down): the action is undone, so nothing shows that didn't happen.
 *
 * Requests go one at a time. Once none are waiting, any gap left between the server's balance
 * and the ledger's cash is written down as an `adjustment` (see lib/ledger): never a deposit,
 * so net deposits and the return stay true.
 *
 * Demo and signed-out accounts never use this; their ledger is the whole story.
 */

/** A server answer: done (with the balance after), refused (with the balance, if known), or none. */
export type Answer<T = object> = ({ ok: true; cash: number } & T) | { ok: false; refused: true; cash: number | null; error?: string } | { ok: false; refused: false };

export interface MoneyApi {
  /** The balance the server holds; refused never happens, null cash means none saved yet. */
  loadCash(): Promise<Answer>;
  deposit(id: string, amount: number): Promise<Answer<{ credited: number }>>;
  withdraw(id: string, amount: number): Promise<Answer>;
  earnings(id: string, amount: number): Promise<Answer<{ credited: number }>>;
  /** Save a new call; the server takes its money (or refuses when cash is short). */
  newCall(take: Take): Promise<Answer>;
  invest(takeId: string, id: string, amount: number): Promise<Answer>;
  /** Sell `share` (0–1) of a call; `proceeds` is what the server paid for it. */
  sell(takeId: string, id: string, share: number): Promise<Answer<{ proceeds: number; sold: boolean }>>;
  settle(takeId: string): Promise<Answer<{ take: Pick<Take, 'status' | 'valueUsd' | 'marketPct'> }>>;
}

/** A change to the store, one function per piece of state, plus a message to show. */
export interface Patch {
  ledger?: (l: CashEntry[]) => CashEntry[];
  takes?: (t: Take[]) => Take[];
  events?: (e: TakeEvent[]) => TakeEvent[];
  notice?: string;
}

type Deposit = Extract<CashEntry, { kind: 'deposit' }>;
type Withdrawal = Extract<CashEntry, { kind: 'withdrawal' }>;
type Earnings = Extract<CashEntry, { kind: 'earnings' }>;

const OFFLINE = 'Couldn’t reach Foresia, so nothing changed. Try again in a moment.';
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const round = (n: number) => Math.round(n * 100) / 100;
const refusedWhy = (a: { refused: boolean; error?: string }) => (a.refused ? a.error ?? 'Foresia couldn’t do that.' : OFFLINE);

/**
 * The gap between the server's balance and the ledger's cash, as one correction entry; null
 * when they agree to the cent. The first one after sign-in (`opening`) is dated when the
 * account opened, so the balance chart doesn't start below zero.
 */
export function reconcile(server: number, takes: Take[], ledger: CashEntry[], now: Date, opening = false): CashEntry | null {
  const gap = round(server - cashNow(takes, ledger));
  if (Math.abs(gap) < 0.01) return null;
  const at = opening ? new Date(Math.min(now.getTime(), openedAt(ledger, takes))) : now;
  return { id: `adj-${now.getTime()}`, at: at.toISOString(), kind: 'adjustment', amount: gap };
}

export interface SellPlan {
  /** All of it: the call ends at the sale. */
  all: boolean;
  share: number;
  /** The call after the sale: sold, or smaller and still live. */
  take: Take;
  /** Part sales only: the sold slice, as its own position. */
  sale?: Extract<CashEntry, { kind: 'sale' }>;
  /** Double downs into the call, scaled to what's left (part sales only). */
  events: (es: TakeEvent[]) => TakeEvent[];
}

/** Sell `amount` of a live call (within a cent of its value is all of it). The same for every account. */
export function planSale(t: Take, amount: number, events: TakeEvent[], at: string): SellPlan {
  if (amount >= t.valueUsd - 0.005) return { all: true, share: 1, take: soldSlice(t, 1, at), events: (es) => es };
  const share = amount / t.valueUsd;
  const adds = topUps(events, t.id).map((e) => ({ at: e.at, amount: e.amountUsd * share }));
  return {
    all: false,
    share,
    take: keepShare(t, share),
    sale: { id: `sale-${t.id}-${at}`, at, kind: 'sale', amount, take: soldSlice(t, share, at, `${t.id}:sold:${at}`), adds },
    events: (es) => es.map((e) => (e.type === 'take.invested' && e.takeId === t.id && e.id.includes(DOUBLE_DOWN_TAG) ? { ...e, amountUsd: e.amountUsd * (1 - share) } : e)),
  };
}

const swap = (id: string, next: Take) => (ts: Take[]) => ts.map((x) => (x.id === id ? next : x));

export class MoneySync {
  private waiting = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private server: number | null = null;
  private opened = false;
  /** Earnings months and settling calls already asked about, so they aren't asked twice at once. */
  private asked = new Set<string>();

  constructor(
    private api: MoneyApi,
    private apply: (p: Patch) => void,
    /** Called after each answer, so the store can reconcile once nothing is waiting. */
    private changed: () => void = () => {},
  ) {}

  /** True while a request is out. */
  get busy() {
    return this.waiting > 0;
  }

  /**
   * Once nothing is waiting and the server's balance is known: the correction that makes the
   * ledger match it, or null when it already does.
   */
  reconcile(takes: Take[], ledger: CashEntry[], now = new Date()): CashEntry | null {
    if (this.waiting || this.server === null) return null;
    const e = reconcile(this.server, takes, ledger, now, !this.opened);
    this.opened = true;
    return e;
  }

  /** One request at a time, so each answer is the latest balance. */
  private run<A extends Answer<object>>(send: () => Promise<A>, done: (a: A) => Patch | null | void): Promise<void> {
    this.waiting++;
    const p = this.queue
      .then(async () => {
        let a: A;
        try {
          a = await send();
        } catch {
          a = { ok: false, refused: false } as A;
        }
        if (a.ok || (a.refused && a.cash !== null)) this.server = a.cash;
        const patch = done(a);
        if (patch) this.apply(patch);
      })
      .finally(() => {
        this.waiting--;
        this.changed();
      });
    this.queue = p.catch(() => {});
    return p;
  }

  /** After sign-in, once the account's calls have loaded: read the balance to start from. */
  open(): Promise<void> {
    return this.run(() => this.api.loadCash(), () => null);
  }

  /** Money in (Add money, invite bonus). Only what the server credits stays. */
  deposit(e: Deposit): Promise<void> {
    this.apply({ ledger: (l) => [...l, e] });
    return this.run(
      () => this.api.deposit(e.id, e.amount),
      (a) => {
        if (!a.ok) return { ledger: (l) => l.filter((x) => x.id !== e.id), notice: refusedWhy(a) };
        if (a.credited >= e.amount - 0.005) return null;
        const credited = round(a.credited);
        return {
          ledger: (l) => (credited > 0 ? l.map((x) => (x.id === e.id ? { ...x, amount: credited } : x)) : l.filter((x) => x.id !== e.id)),
          notice: credited > 0 ? `Only ${money(credited)} could be added today. You can add more tomorrow.` : 'You’ve added all you can today. You can add more tomorrow.',
        };
      },
    );
  }

  /** Money out to your bank account. */
  withdraw(e: Withdrawal): Promise<void> {
    this.apply({ ledger: (l) => [...l, e] });
    return this.run(
      () => this.api.withdraw(e.id, e.amount),
      (a) => (a.ok ? null : { ledger: (l) => l.filter((x) => x.id !== e.id), notice: refusedWhy(a) }),
    );
  }

  /** Backer earnings for a month: added only once the server has paid them. */
  earnings(e: Earnings): Promise<void> {
    if (this.asked.has(e.id)) return Promise.resolve();
    this.asked.add(e.id);
    return this.run(
      () => this.api.earnings(e.id, e.amount),
      (a) => {
        // No answer: ask again later.
        if (!a.ok) return void this.asked.delete(e.id);
        if (a.credited < 0.01) return null;
        return { ledger: (l) => (l.some((x) => x.id === e.id) ? l : [...l, { ...e, amount: round(Math.min(e.amount, a.credited)) }]) };
      },
    );
  }

  /** A new call (made, backed or doubted), already added by the store. Undone if the server won't take it. */
  newCall(take: Take, placed?: () => void): Promise<void> {
    return this.run(
      () => this.api.newCall(take),
      (a) => {
        if (a.ok) return void placed?.();
        return { takes: (ts) => ts.filter((x) => x.id !== take.id), notice: a.refused ? `${a.error ?? 'Not enough cash for that.'} Your call wasn’t placed.` : OFFLINE };
      },
    );
  }

  /** Double down, already applied by the store (`before` is the call as it was). */
  doubleDown(before: Take, eventId: string, amount: number): Promise<void> {
    return this.run(
      () => this.api.invest(before.id, eventId, amount),
      (a) => (a.ok ? null : { takes: swap(before.id, before), events: (es) => es.filter((e) => e.id !== eventId), notice: refusedWhy(a) }),
    );
  }

  /**
   * A sale, already applied by the store from `plan`. The server pays its own price for it:
   * that's what the sale records, so the ledger explains every cent.
   */
  sell(before: Take, plan: SellPlan, eventsBefore: TakeEvent[], at: string): Promise<void> {
    const opId = plan.sale?.id ?? `sell-${before.id}-${at}`;
    return this.run(
      () => this.api.sell(before.id, opId, plan.share),
      (a) => {
        if (!a.ok) {
          const mine = eventsBefore.filter((e) => e.takeId === before.id);
          return {
            takes: swap(before.id, before),
            ledger: plan.sale ? (l) => l.filter((x) => x.id !== plan.sale!.id) : undefined,
            events: (es) => es.map((e) => mine.find((m) => m.id === e.id) ?? e),
            notice: refusedWhy(a),
          };
        }
        const paid = round(a.proceeds);
        const local = plan.all ? plan.take.valueUsd : plan.sale!.amount;
        if (Math.abs(paid - local) < 0.01) return null;
        const notice = `Sold for ${money(paid)} at today’s price. It’s in your cash.`;
        if (plan.all) {
          const priced = { ...before, valueUsd: paid, history: [...before.history.slice(0, -1), paid] };
          return { takes: swap(before.id, soldSlice(priced, 1, at)), notice };
        }
        const sale = plan.sale!;
        const slice = soldSlice({ ...before, valueUsd: paid / plan.share }, plan.share, at, sale.take.id);
        return { ledger: (l) => l.map((x) => (x.id === sale.id ? { ...sale, amount: paid, take: slice } : x)), notice };
      },
    );
  }

  /** A live call that reached its end: the server settles it and pays its value into cash. */
  settle(t: Take): Promise<void> {
    if (this.asked.has(t.id)) return Promise.resolve();
    this.asked.add(t.id);
    return this.run(
      () => this.api.settle(t.id),
      (a) => {
        if (!a.ok) {
          // Refused (the server says it hasn't ended yet): leave it until next time. No answer: try again.
          if (!a.refused) this.asked.delete(t.id);
          return null;
        }
        const { status, valueUsd, marketPct } = a.take;
        return { takes: (ts) => ts.map((x) => (x.id === t.id && x.status === 'live' ? { ...x, status, valueUsd, marketPct, history: [...x.history, valueUsd] } : x)) };
      },
    );
  }
}
