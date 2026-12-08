// The agent engine (src/agent.ts) and "Ask the agent" (src/adjust.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSETS, adjustBasket, answerProposal, runAgent } from '../src/index';

const ap = { enabled: true, askBeforeBigMoves: true, capHoldings: true, alertOnChallenge: true };
const holdings = [
  { assetId: 'nvda', weight: 35, reason: '' },
  { assetId: 'msft', weight: 35, reason: '' },
  { assetId: 'gold', weight: 30, reason: '' },
];
const base = {
  takeId: 't',
  status: 'live' as const,
  investedUsd: 1000,
  holdings,
  autopilot: ap,
  entry: { at: '2026-12-01T00:00:00Z', prices: { nvda: 100, msft: 100, gold: 100 } },
  allowlist: ASSETS,
  name: (id: string) => id,
};
const at = (h: number) => new Date(Date.UTC(2026, 11, 7, h));

test('no drift: tracks value and logs a check, nothing else', () => {
  const r = runAgent({ ...base, prices: { nvda: 101, msft: 100, gold: 100 }, now: at(0) });
  assert.equal(r.events.length, 0);
  assert.ok(r.state.valueUsd! > 1000);
  assert.match(r.state.log!.at(-1)!.text, /^Checked 3 holdings/);
});

test('big drift asks first, waits, and approval executes and resets', () => {
  const first = runAgent({ ...base, prices: { nvda: 200, msft: 100, gold: 100 }, now: at(1) });
  assert.equal(first.events[0]?.type, 'rebalance.approval_requested');
  const again = runAgent({ ...base, prices: { nvda: 210, msft: 100, gold: 100 }, now: at(2), state: first.state });
  assert.equal(again.events.filter((e) => e.type.startsWith('rebalance')).length, 0);
  const ok = answerProposal({ takeId: 't', holdings, prices: { nvda: 200, msft: 100, gold: 100 }, now: at(3), state: first.state }, first.state.pending!.id, true);
  assert.ok(!('error' in ok));
  if ('error' in ok) return;
  assert.deepEqual(ok.events.map((e) => e.type), ['rebalance.approved', 'rebalance.executed']);
  const after = runAgent({ ...base, prices: { nvda: 200, msft: 100, gold: 100 }, now: at(4), state: ok.state });
  assert.equal(after.events.length, 0);
});

test('a no keeps it quiet for a day', () => {
  const first = runAgent({ ...base, prices: { nvda: 200, msft: 100, gold: 100 }, now: at(1) });
  const no = answerProposal({ takeId: 't', holdings, prices: {}, now: at(2), state: first.state }, first.state.pending!.id, false);
  if ('error' in no) throw new Error(no.error);
  assert.equal(runAgent({ ...base, prices: { nvda: 200, msft: 100, gold: 100 }, now: at(3), state: no.state }).note, 'quiet after a no');
});

test('take profit alerts once, not every run', () => {
  const tp = { ...ap, takeProfitPct: 25 };
  const a = runAgent({ ...base, autopilot: tp, prices: { nvda: 140, msft: 140, gold: 140 }, now: at(0) });
  assert.ok(a.events.some((e) => e.type === 'guard.take_profit'));
  const b = runAgent({ ...base, autopilot: tp, prices: { nvda: 141, msft: 141, gold: 141 }, now: at(1), state: a.state });
  assert.ok(!b.events.some((e) => e.type === 'guard.take_profit'));
});

test('agent off only tracks value', () => {
  assert.equal(runAgent({ ...base, autopilot: { ...ap, enabled: false }, prices: { nvda: 300, msft: 100, gold: 100 }, now: at(0) }).note, 'agent off');
});

test('ask the agent: common requests, never-buy, and nonsense', () => {
  const cur = [
    { assetId: 'nvda', weight: 35, reason: '' },
    { assetId: 'msft', weight: 30, reason: '' },
    { assetId: 'btc', weight: 20, reason: '' },
    { assetId: 'tsm', weight: 15, reason: '' },
  ];
  const sum = (h: { weight: number }[]) => h.reduce((s, x) => s + x.weight, 0);
  for (const q of ['less crypto', 'add gold', 'make it safer', 'sell Microsoft', 'more Bitcoin']) {
    const r = adjustBasket(q, cur, ASSETS);
    assert.ok(r.changed, q);
    assert.equal(sum(r.holdings), 100, q);
  }
  assert.equal(adjustBasket('no crypto', cur, ASSETS).holdings.some((h) => h.assetId === 'btc'), false);
  assert.equal(adjustBasket('add solana', cur, ASSETS, { neverBuy: ['Crypto'] }).changed, false);
  assert.equal(adjustBasket('what is the weather', cur, ASSETS).changed, false);
  // A held prediction market missing from the market list doesn't block changes.
  const withPm = [{ assetId: 'jp-POLY-1', weight: 13, reason: '' }, ...cur.slice(0, 2).map((h) => ({ ...h })), { assetId: 'spy', weight: 22, reason: '' }];
  withPm[1].weight = 35;
  withPm[2].weight = 30;
  assert.ok(adjustBasket('add gold', withPm, ASSETS).changed);
});
