// Money on a signed-in account (src/lib/moneySync.ts), against a mocked API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Take, TakeEvent } from '@called-it/shared';
import { MoneySync, planSale, type Answer, type MoneyApi, type Patch } from '../src/lib/moneySync';
import { balanceSeries, cashNow, DOUBLE_DOWN_TAG, flows, rangeReturn, type CashEntry } from '../src/lib/ledger';

const DAY = 86_400_000;
const NOW = Date.now();
const iso = (t: number) => new Date(t).toISOString();

function take(id: string, invested: number, value = invested, extra: Partial<Take> = {}): Take {
  return {
    id,
    authorHandle: 'alex',
    authorName: 'Alex',
    text: 'x',
    portfolio: { title: 'T', thesis: '', horizon: '1yr', risk: 'Balanced', holdings: [{ assetId: 'nvda', weight: 100, reason: '' }] } as unknown as Take['portfolio'],
    investedUsd: invested,
    valueUsd: value,
    createdAt: iso(NOW - 30 * DAY),
    resolvesAt: iso(NOW + 300 * DAY),
    status: 'live',
    autopilot: { enabled: false } as Take['autopilot'],
    copies: 0,
    history: [invested, value],
    ...extra,
  };
}

/** The store, as plain state, plus the sync wired to it the way StoreProvider wires it. */
function harness(api: Partial<MoneyApi>, start: { takes?: Take[]; ledger?: CashEntry[]; events?: TakeEvent[] } = {}) {
  const s = { takes: start.takes ?? [], ledger: start.ledger ?? [], events: start.events ?? [], notices: [] as string[] };
  const apply = (p: Patch) => {
    if (p.takes) s.takes = p.takes(s.takes);
    if (p.ledger) s.ledger = p.ledger(s.ledger);
    if (p.events) s.events = p.events(s.events);
    if (p.notice) s.notices.push(p.notice);
  };
  const offline = async () => ({ ok: false, refused: false }) as const;
  const sync = new MoneySync({ loadCash: offline, deposit: offline, withdraw: offline, earnings: offline, newCall: offline, invest: offline, sell: offline, settle: offline, ...api } as MoneyApi, apply, () => {
    // The store's reconcile effect: once nothing is waiting, write down any gap.
    const e = sync.reconcile(s.takes, s.ledger);
    if (e) s.ledger = e.kind === 'adjustment' && Date.parse(e.at) < NOW - 1000 ? [e, ...s.ledger] : [...s.ledger, e];
  });
  return { s, sync, apply };
}

const ok = <T extends object>(cash: number, rest?: T) => async () => ({ ok: true as const, cash, ...(rest as T) });
const allTime = (s: { takes: Take[]; ledger: CashEntry[]; events: TakeEvent[] }) => rangeReturn(balanceSeries(s.takes, s.ledger, s.events), Infinity).usd;

test('sign-in, server holds more than the ledger: one correction, not a deposit, return unchanged', async () => {
  const live = take('me-1', 1000, 1100);
  const { s, sync } = harness({ loadCash: ok(4000) }, { takes: [live] });
  await sync.open();
  assert.equal(s.ledger.length, 1);
  assert.equal(s.ledger[0].kind, 'adjustment');
  assert.equal(s.ledger[0].amount, 5000);
  // Dated when the account opened, so cash never dips below zero on the chart.
  assert.equal(s.ledger[0].at, live.createdAt);
  assert.equal(cashNow(s.takes, s.ledger), 4000);
  assert.equal(flows(s.ledger).net, 0);
  // The only gain is the call's +100.
  assert.ok(Math.abs(allTime(s) - 100) < 0.01);
});

test('sign-in, server holds less than the ledger: a negative correction, deposits and return untouched', async () => {
  const ledger: CashEntry[] = [{ id: 'dep-1', at: iso(NOW - 40 * DAY), kind: 'deposit', amount: 1000, method: 'bank' }];
  const { s, sync } = harness({ loadCash: ok(250) }, { ledger, takes: [take('me-1', 500, 520)] });
  const before = allTime(s);
  await sync.open();
  const adj = s.ledger.find((e) => e.kind === 'adjustment')!;
  assert.equal(adj.amount, -250);
  assert.equal(cashNow(s.takes, s.ledger), 250);
  assert.equal(flows(s.ledger).net, 1000);
  assert.ok(Math.abs(allTime(s) - before) < 0.01);
});

test('sign-in offline: nothing is written', async () => {
  const { s, sync } = harness({}, { takes: [take('me-1', 500)] });
  await sync.open();
  assert.deepEqual(s.ledger, []);
});

test('a later gap (money from another device) is a correction too, and the return holds', async () => {
  const { s, sync } = harness({ loadCash: ok(0), withdraw: ok(700) });
  await sync.open();
  s.ledger.push({ id: 'dep-1', at: iso(NOW - DAY), kind: 'deposit', amount: 1000, method: 'bank' });
  const before = allTime(s);
  // Server says 700 after a 200 withdrawal: 100 went somewhere this device didn't see.
  await sync.withdraw({ id: 'wd-1', at: iso(NOW), kind: 'withdrawal', amount: 200, to: 'Chase' });
  assert.equal(cashNow(s.takes, s.ledger), 700);
  assert.equal(flows(s.ledger).net, 800);
  assert.equal(s.ledger.filter((e) => e.kind === 'adjustment').length, 1);
  assert.ok(Math.abs(allTime(s) - before) < 0.01);
});

test('deposit: only what the server credits stays, as a deposit', async () => {
  const { s, sync } = harness({ loadCash: ok(0), deposit: ok(600, { credited: 600 }) });
  await sync.open();
  await sync.deposit({ id: 'dep-1', at: iso(NOW), kind: 'deposit', amount: 1000, method: 'bank', from: 'Chase' });
  assert.deepEqual(s.ledger.map((e) => [e.kind, e.amount]), [['deposit', 600]]);
  assert.equal(cashNow(s.takes, s.ledger), 600);
  assert.match(s.notices[0], /Only \$600\.00/);
});

test('deposit offline: undone, nothing left behind', async () => {
  const { s, sync } = harness({ loadCash: ok(50) });
  await sync.open();
  const before = structuredClone(s.ledger);
  await sync.deposit({ id: 'dep-1', at: iso(NOW), kind: 'deposit', amount: 100, method: 'card' });
  assert.deepEqual(s.ledger, before);
  assert.equal(cashNow(s.takes, s.ledger), 50);
  assert.match(s.notices[0], /Couldn’t reach Foresia/);
});

test('withdraw refused: undone, and cash follows the server', async () => {
  const { s, sync } = harness({ loadCash: ok(300), withdraw: async () => ({ ok: false, refused: true, cash: 120, error: 'Not enough cash for that.' }) });
  await sync.open();
  await sync.withdraw({ id: 'wd-1', at: iso(NOW), kind: 'withdrawal', amount: 200, to: 'Chase' });
  assert.ok(!s.ledger.some((e) => e.kind === 'withdrawal'));
  assert.equal(cashNow(s.takes, s.ledger), 120);
  assert.equal(s.notices[0], 'Not enough cash for that.');
});

test('a new call refused for short cash is taken back out', async () => {
  const { s, sync } = harness({ loadCash: ok(100), newCall: async () => ({ ok: false, refused: true, cash: 100, error: 'Not enough cash for that.' }) });
  await sync.open();
  const t = take('me-new', 500, 500, { createdAt: iso(NOW) });
  let placed = false;
  s.takes = [t, ...s.takes];
  await sync.newCall(t, () => (placed = true));
  assert.equal(placed, false);
  assert.deepEqual(s.takes, []);
  assert.equal(cashNow(s.takes, s.ledger), 100);
  assert.match(s.notices[0], /Not enough cash for that\. Your call wasn’t placed\./);
});

test('a new call the server takes stays, and the opening correction covers it once', async () => {
  const { s, sync } = harness({ loadCash: ok(1000), newCall: ok(600) });
  await sync.open();
  const t = take('me-new', 400, 400, { createdAt: iso(NOW) });
  s.takes = [t];
  let placed = false;
  await sync.newCall(t, () => (placed = true));
  assert.ok(placed);
  assert.equal(cashNow(s.takes, s.ledger), 600);
  assert.equal(s.ledger.filter((e) => e.kind === 'adjustment').length, 1);
});

test('sell all: the sale pays what the server paid', async () => {
  const t = take('me-1', 1000, 1100);
  const { s, sync, apply } = harness({ loadCash: ok(0), sell: ok(1120, { proceeds: 1120, sold: true }) }, { takes: [t] });
  await sync.open();
  const at = iso(NOW);
  const plan = planSale(t, 1100, s.events, at);
  apply({ takes: (ts) => ts.map((x) => (x.id === t.id ? plan.take : x)) });
  const adjBefore = s.ledger.filter((e) => e.kind === 'adjustment').length;
  await sync.sell(t, plan, s.events, at);
  const sold = s.takes[0];
  assert.equal(sold.sold, true);
  assert.equal(sold.valueUsd, 1120);
  assert.equal(cashNow(s.takes, s.ledger), 1120);
  // Explained by the sale itself: no new correction.
  assert.equal(s.ledger.filter((e) => e.kind === 'adjustment').length, adjBefore);
});

test('sell part (after a double down): the slice records the server price; double downs scale', async () => {
  const t = take('me-1', 1000, 1200);
  const dd: TakeEvent = { id: `me-1${DOUBLE_DOWN_TAG}${iso(NOW - DAY)}`, takeId: 'me-1', at: iso(NOW - DAY), type: 'take.invested', amountUsd: 400, holdings: [] } as TakeEvent;
  const { s, sync, apply } = harness({ loadCash: ok(0), sell: ok(305, { proceeds: 305, sold: false }) }, { takes: [t], events: [dd] });
  await sync.open();
  const at = iso(NOW);
  const plan = planSale(t, 300, s.events, at);
  assert.equal(plan.share, 0.25);
  apply({ takes: (ts) => ts.map((x) => (x.id === t.id ? plan.take : x)), events: plan.events, ledger: (l) => [...l, plan.sale!] });
  await sync.sell(t, plan, [dd], at);
  const sale = s.ledger.find((e) => e.kind === 'sale')!;
  assert.equal(sale.amount, 305);
  assert.equal(s.takes[0].investedUsd, 750);
  assert.equal((s.events[0] as Extract<TakeEvent, { type: 'take.invested' }>).amountUsd, 300);
  assert.equal(cashNow(s.takes, s.ledger), 305);
  assert.match(s.notices[0], /\$305\.00/);
});

test('sell offline: the call, its double downs and the ledger go back as they were', async () => {
  const t = take('me-1', 1000, 1200);
  const dd: TakeEvent = { id: `me-1${DOUBLE_DOWN_TAG}x`, takeId: 'me-1', at: iso(NOW - DAY), type: 'take.invested', amountUsd: 400, holdings: [] } as TakeEvent;
  const { s, sync, apply } = harness({ loadCash: ok(0) }, { takes: [t], events: [dd] });
  await sync.open();
  const snapshot = structuredClone({ takes: s.takes, ledger: s.ledger, events: s.events });
  const at = iso(NOW);
  const plan = planSale(t, 300, s.events, at);
  apply({ takes: (ts) => ts.map((x) => (x.id === t.id ? plan.take : x)), events: plan.events, ledger: (l) => [...l, plan.sale!] });
  await sync.sell(t, plan, [dd], at);
  assert.deepEqual({ takes: s.takes, ledger: s.ledger, events: s.events }, snapshot);
});

test('double down refused: the call and its event are undone', async () => {
  const t = take('me-1', 1000, 1000);
  const { s, sync, apply } = harness({ loadCash: ok(0), invest: async () => ({ ok: false, refused: true, cash: 0, error: 'Not enough cash for that.' }) }, { takes: [t] });
  await sync.open();
  const snapshot = structuredClone({ takes: s.takes, ledger: s.ledger, events: s.events });
  const evId = `me-1${DOUBLE_DOWN_TAG}${iso(NOW)}`;
  apply({ takes: (ts) => ts.map((x) => ({ ...x, investedUsd: 1200, valueUsd: 1200 })), events: (es) => [{ id: evId, takeId: 'me-1', at: iso(NOW), type: 'take.invested', amountUsd: 200, holdings: [] } as TakeEvent, ...es] });
  await sync.doubleDown(t, evId, 200);
  assert.deepEqual({ takes: s.takes, ledger: s.ledger, events: s.events }, snapshot);
});

test('settle: the server’s result and payout land; asked once', async () => {
  const t = take('me-1', 400, 430, { resolvesAt: iso(NOW - DAY) });
  let asked = 0;
  const { s, sync } = harness({ loadCash: ok(0), settle: async () => (asked++, { ok: true as const, cash: 424, take: { status: 'called' as const, valueUsd: 424, marketPct: 1 } }) }, { takes: [t] });
  await sync.open();
  await Promise.all([sync.settle(t), sync.settle(t)]);
  assert.equal(asked, 1);
  assert.equal(s.takes[0].status, 'called');
  assert.equal(cashNow(s.takes, s.ledger), 424);
});

test('backer earnings: added only for what the server paid, once', async () => {
  const { s, sync } = harness({ loadCash: ok(0), earnings: ok(5, { credited: 5 }) });
  await sync.open();
  const e = { id: 'earn-2026-11', at: iso(NOW), kind: 'earnings' as const, amount: 8 };
  await Promise.all([sync.earnings(e), sync.earnings(e)]);
  assert.deepEqual(s.ledger.map((x) => [x.kind, x.amount]), [['earnings', 5]]);
  assert.equal(cashNow(s.takes, s.ledger), 5);
});

test('while requests are out nothing is reconciled; afterwards, one correction at most', async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const { s, sync } = harness({ loadCash: ok(0), deposit: async (_id, amount) => (await gate, { ok: true as const, cash: 0, credited: amount }) });
  await sync.open();
  const a = sync.deposit({ id: 'dep-a', at: iso(NOW), kind: 'deposit', amount: 100, method: 'bank' });
  const b = sync.deposit({ id: 'dep-b', at: iso(NOW), kind: 'deposit', amount: 50, method: 'bank' });
  assert.ok(sync.busy);
  assert.equal(sync.reconcile(s.takes, s.ledger), null);
  release();
  await Promise.all([a, b]);
  // The mock server kept 0: one correction of −150 after both, not one per request.
  assert.deepEqual(s.ledger.filter((e) => e.kind === 'adjustment').map((e) => e.amount), [-150]);
});
