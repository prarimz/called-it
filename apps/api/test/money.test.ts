// Money actions for signed-in accounts (src/money.ts): one request each, the server's balance back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kv, addId, getTake, listIds, putTake, type SavedTake } from '../src/store';
import { DAILY_TOPUP, depositCash, payEarnings, readCash, trustedTake, valueNow, withdrawCash, writeCash } from '../src/integrity';
import { investInCall, sellCall, settleCall } from '../src/money';
import { readState, writeState } from '../src/agentRuns';
import { site } from '../src/site';

const store = kv(undefined);
const NOW = new Date('2026-12-08T12:00:00Z');

/** A saved live call of `invested`, entered at nvda 100 / gold 50 / spy 600. */
async function call(userId: string, id: string, invested: number, extra: Partial<SavedTake> = {}) {
  const sent = {
    id,
    authorHandle: 'alex',
    authorName: 'Alex',
    text: 'x',
    portfolio: { holdings: [{ assetId: 'nvda', weight: 60 }, { assetId: 'gold', weight: 40 }] },
    investedUsd: invested,
    valueUsd: invested,
    history: [invested],
    createdAt: NOW.toISOString(),
    resolvesAt: '2027-06-01T00:00:00Z',
    status: 'live' as const,
    copies: 0,
  };
  const t = { ...trustedTake(sent, null, { nvda: 100, gold: 50, spy: 600 }, NOW), ownerId: userId, updatedAt: '', ...extra } as SavedTake;
  await putTake(store, t);
  await addId(store, userId, id);
  return t;
}

test('deposit: paid from the daily allowance, once per id', async () => {
  const a = await depositCash(store, 'm1', 'dep-1', 600);
  assert.deepEqual(a, { ok: true, cash: 600, credited: 600 });
  // The same request again (a retry) adds nothing.
  assert.deepEqual(await depositCash(store, 'm1', 'dep-1', 600), a);
  assert.equal(await readCash(store, 'm1'), 600);
  // Beyond the allowance only the rest is credited, and the answer says so.
  const b = await depositCash(store, 'm1', 'dep-2', DAILY_TOPUP);
  assert.equal(b.ok && b.credited, DAILY_TOPUP - 600);
  assert.equal(b.ok && b.cash, DAILY_TOPUP);
});

test('withdraw: refused when short, nothing taken', async () => {
  await writeCash(store, 'm2', 300);
  const no = await withdrawCash(store, 'm2', 'wd-1', 500);
  assert.equal(no.ok, false);
  assert.equal(!no.ok && no.status, 402);
  assert.equal(!no.ok && no.cash, 300);
  assert.deepEqual(await withdrawCash(store, 'm2', 'wd-2', 120), { ok: true, cash: 180 });
  assert.deepEqual(await withdrawCash(store, 'm2', 'wd-2', 120), { ok: true, cash: 180 });
  assert.equal(await readCash(store, 'm2'), 180);
});

test('backer earnings: each month is paid once', async () => {
  await writeCash(store, 'm3', 0);
  assert.equal((await payEarnings(store, 'm3', 'earn-2026-11', 12.5)).ok, true);
  await payEarnings(store, 'm3', 'earn-2026-11', 12.5);
  assert.equal(await readCash(store, 'm3'), 12.5);
});

test('sell part of a call: credits its share of the server value and shrinks it', async () => {
  await writeCash(store, 'm4', 0);
  await call('m4', 'sell-part', 1000);
  // nvda +10%, gold flat: worth 1060.
  const prices = { nvda: 110, gold: 50, spy: 600 };
  const a = await sellCall({ store, userId: 'm4', prices, now: NOW }, 'sell-part', 'sale-1', 0.25);
  assert.deepEqual(a, { ok: true, cash: 265, proceeds: 265, sold: false });
  const left = (await getTake(store, 'sell-part'))!;
  assert.equal(left.investedUsd, 750);
  assert.equal(left.valueUsd, 795);
  // Still valued right afterwards: 750 in, same prices, worth 795.
  assert.equal(valueNow(left, null, prices, NOW), 795);
  // A retry pays nothing more.
  await sellCall({ store, userId: 'm4', prices, now: NOW }, 'sell-part', 'sale-1', 0.25);
  assert.equal(await readCash(store, 'm4'), 265);
});

test('sell all of a call: credits its value, drops it from your list, and only once', async () => {
  await writeCash(store, 'm5', 10);
  await call('m5', 'sell-all', 500);
  const a = await sellCall({ store, userId: 'm5', prices: { nvda: 90, gold: 50 }, now: NOW }, 'sell-all', 'sale-a', 1);
  assert.deepEqual(a, { ok: true, cash: 480, proceeds: 470, sold: true });
  assert.deepEqual(await listIds(store, 'm5'), []);
  const again = await sellCall({ store, userId: 'm5', prices: { nvda: 90, gold: 50 }, now: NOW }, 'sell-all', 'sale-b', 1);
  assert.equal(again.ok, false);
  assert.equal(await readCash(store, 'm5'), 480);
});

test('a doubt is worth what the call loses', async () => {
  await writeCash(store, 'm6', 0);
  await call('m6', 'doubt-1', 1000, { side: 'short' });
  const a = await sellCall({ store, userId: 'm6', prices: { nvda: 90, gold: 50 }, now: NOW }, 'doubt-1', 'sale-d', 1);
  assert.equal(a.ok && a.proceeds, 1060);
});

test('double down: refused when cash is short; otherwise spends it and keeps the value right', async () => {
  await writeCash(store, 'm7', 100);
  await call('m7', 'dd-1', 1000);
  const prices = { nvda: 120, gold: 50, spy: 600 };
  const no = await investInCall({ store, userId: 'm7', prices, now: NOW }, 'dd-1', 'dd-a', 500);
  assert.equal(!no.ok && no.status, 402);
  assert.equal((await getTake(store, 'dd-1'))!.investedUsd, 1000);
  await writeCash(store, 'm7', 600);
  const ok = await investInCall({ store, userId: 'm7', prices, now: NOW }, 'dd-1', 'dd-b', 500);
  assert.equal(ok.ok && ok.cash, 100);
  const t = (await getTake(store, 'dd-1'))!;
  assert.equal(t.investedUsd, 1500);
  // Worth 1120 before, plus 500 bought at today's prices.
  assert.equal(t.valueUsd, 1620);
  assert.equal(valueNow(t, null, prices, NOW), 1620);
});

test('double down: the agent restarts its baseline at today’s prices', async () => {
  await writeCash(store, 'm8', 1000);
  await call('m8', 'dd-agent', 1000);
  await writeState(store, 'dd-agent', { rebalanceTimes: [], values: [{ at: NOW.toISOString(), valueUsd: 1100 }], seq: 0, lastRunAt: NOW.toISOString(), valueUsd: 1100, baseline: { at: NOW.toISOString(), prices: { nvda: 100, gold: 50 }, valueUsd: 1100 } });
  const prices = { nvda: 110, gold: 50 };
  // From the baseline: 1100 × 1.06 = 1166, plus 200.
  const ok = await investInCall({ store, userId: 'm8', prices, now: NOW }, 'dd-agent', 'dd-c', 200);
  assert.equal(ok.ok && ok.take.valueUsd, 1366);
  const s = await readState(store, 'dd-agent');
  assert.deepEqual(s.baseline, { at: NOW.toISOString(), prices: { nvda: 110, gold: 50 }, valueUsd: 1366 });
});

test('settle: only once the call has ended, and pays its value once', async () => {
  await writeCash(store, 'm9', 0);
  await call('m9', 'settle-1', 400, { resolvesAt: '2026-12-01T00:00:00Z' });
  const early = await settleCall({ store, userId: 'm9', prices: {}, now: new Date('2026-11-30T00:00:00Z') }, 'settle-1');
  assert.equal(!early.ok && early.status, 409);
  const prices = { nvda: 110, gold: 50, spy: 606 };
  const a = await settleCall({ store, userId: 'm9', prices, now: NOW }, 'settle-1');
  assert.equal(a.ok && a.cash, 424);
  assert.equal(a.ok && a.take.status, 'called');
  const b = await settleCall({ store, userId: 'm9', prices, now: NOW }, 'settle-1');
  assert.equal(b.ok && b.cash, 424);
});

test('someone else’s call can’t be sold, doubled or settled', async () => {
  await call('owner', 'theirs', 100);
  for (const a of [
    await sellCall({ store, userId: 'thief', prices: {}, now: NOW }, 'theirs', 'x-1', 1),
    await investInCall({ store, userId: 'thief', prices: {}, now: NOW }, 'theirs', 'x-2', 1),
    await settleCall({ store, userId: 'thief', prices: {}, now: new Date('2030-01-01') }, 'theirs'),
  ]) assert.equal(!a.ok && a.status, 404);
});

test('money routes need sign-in', async () => {
  for (const path of ['/api/my/cash/deposit', '/api/my/cash/withdraw', '/api/my/cash/earnings', '/api/my/takes/t1/invest', '/api/my/takes/t1/sell', '/api/my/takes/t1/settle']) {
    assert.equal((await site.request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401, path);
  }
});
