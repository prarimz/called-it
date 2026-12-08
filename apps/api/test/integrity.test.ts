// The server decides balances and call numbers (src/integrity.ts); the app only asks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kv } from '../src/store';
import { DAILY_TOPUP, creditSale, requestCash, serverValue, spendOnCall, trustedTake } from '../src/integrity';
import { sameSecret } from '../src/telemetry';
import { readLink, LinkError } from '../src/ai/fromLink';
import { site } from '../src/site';
import type { SavedTake } from '../src/store';

test('cash: spending is free, top-ups are capped per day', async () => {
  const store = kv(undefined);
  assert.equal(await requestCash(store, 'c1', 500), 500);
  assert.equal(await requestCash(store, 'c1', 200), 200);
  // Asking for $10M only gets what's left of today's allowance.
  assert.equal(await requestCash(store, 'c1', 10_000_000), 200 + (DAILY_TOPUP - 500));
});

test('cash: a sale is credited once at the server value, then the allowance applies', async () => {
  const store = kv(undefined);
  await requestCash(store, 'c2', DAILY_TOPUP); // use up today's allowance
  await creditSale(store, 'c2', 120);
  assert.equal(await requestCash(store, 'c2', DAILY_TOPUP + 150), DAILY_TOPUP + 120);
  // The credit is spent; nothing more comes back.
  assert.equal(await requestCash(store, 'c2', DAILY_TOPUP + 500), DAILY_TOPUP + 120);
});

test('call value comes from entry and live prices; unpriced holdings count as flat', () => {
  const h = [{ assetId: 'a', weight: 50 }, { assetId: 'b', weight: 50 }];
  assert.equal(serverValue(1000, h, { a: 100, b: 100 }, { a: 110, b: 90 }), 1000);
  assert.equal(serverValue(1000, h, { a: 100 }, { a: 120 }), 1100);
});

const sent = {
  id: 't1',
  authorHandle: 'alex',
  authorName: 'Alex',
  text: 'x',
  portfolio: { holdings: [{ assetId: 'nvda', weight: 60 }, { assetId: 'gold', weight: 40 }] },
  investedUsd: 1000,
  valueUsd: 999_999,
  history: [1, 999_999],
  createdAt: '2020-01-01T00:00:00Z',
  resolvesAt: '2027-01-01T00:00:00Z',
  status: 'called' as const,
  copies: 50_000,
  entry: { at: '2020-01-01T00:00:00Z', prices: { nvda: 1, gold: 1 } },
};

test('a call: the app cannot set its value, status, backers, entry or start date', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  const first = trustedTake(sent, null, { nvda: 100, gold: 50, spy: 600 }, now);
  assert.equal(first.valueUsd, 1000);
  assert.equal(first.status, 'live');
  assert.equal(first.copies, 0);
  assert.deepEqual(first.entry?.prices, { nvda: 100, gold: 50, spy: 600 });
  assert.equal(first.createdAt, now.toISOString());
  assert.deepEqual(first.history, [1000]);

  // Later save: invested is locked, value follows server prices (+10% on both).
  const stored = { ...first, ownerId: 'u', updatedAt: '' } as SavedTake;
  const later = trustedTake({ ...sent, investedUsd: 1_000_000 }, stored, { nvda: 110, gold: 55, spy: 606 }, new Date('2026-12-08T14:00:00Z'));
  assert.equal(later.investedUsd, 1000);
  assert.equal(later.valueUsd, 1100);
  assert.equal(later.marketPct, 1);
  assert.deepEqual(later.history, [1000, 1100]);
});

test('a call: with no live prices it keeps its last value', () => {
  const stored = { ...trustedTake(sent, null, { nvda: 100, gold: 50 }, new Date()), valueUsd: 1234, ownerId: 'u', updatedAt: '' } as SavedTake;
  assert.equal(trustedTake(sent, stored, {}, new Date()).valueUsd, 1234);
});

test('backing needs sign-in', async () => {
  const res = await site.request('/api/takes/anything/copy', { method: 'POST' });
  assert.equal(res.status, 401);
});

test('a new call spends your balance once, and only if you have it', async () => {
  const store = kv(undefined);
  await requestCash(store, 's1', 1000);
  // Saved first, then the app lowers its own balance: taken once.
  assert.equal(await spendOnCall(store, 's1', 300), 700);
  assert.equal(await requestCash(store, 's1', 700), 700);
  // The app lowers its balance first, then the save arrives: still taken once.
  assert.equal(await requestCash(store, 's1', 500), 500);
  assert.equal(await spendOnCall(store, 's1', 200), 500);
  // Not enough money: refused, nothing taken.
  assert.equal(await spendOnCall(store, 's1', 5000), null);
  assert.equal(await requestCash(store, 's1', 500), 500);
});

test('admin token comparison', () => {
  assert.equal(sameSecret('abc123', 'abc123'), true);
  assert.equal(sameSecret('abc124', 'abc123'), false);
  assert.equal(sameSecret('abc', 'abc123'), false);
  assert.equal(sameSecret('', 'abc123'), false);
});

test('reading a link refuses IPs in any spelling, logins in links, and redirects to private places', async () => {
  for (const bad of ['http://2130706433/', 'http://0x7f000001/', 'http://[::1]/', 'http://user:pw@example.com/', 'http://intranet/', 'http://printer.lan/']) {
    await assert.rejects(readLink(bad), LinkError, bad);
  }
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } })) as typeof fetch;
  try {
    await assert.rejects(readLink('https://example.com/story'), LinkError);
  } finally {
    globalThis.fetch = real;
  }
});
