// Guardrails, exit rules and basket checks (src/rules.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSETS, checkStops, decideRebalance, toCappedWeights, validateBasket } from '../src/index';

const allowlist = ASSETS;
const current = [
  { assetId: 'nvda', weight: 35, reason: '' },
  { assetId: 'msft', weight: 35, reason: '' },
  { assetId: 'tsm', weight: 30, reason: '' },
];
const base = {
  now: new Date('2026-12-07T12:00:00Z'),
  takeStatus: 'live' as const,
  autopilotEnabled: true,
  askBeforeBigMoves: true,
  current,
  allowlist,
  rebalanceTimes: [],
  lossExits: [],
  values: [
    { at: '2026-12-07T00:00:00Z', valueUsd: 1000 },
    { at: '2026-12-07T11:00:00Z', valueUsd: 1000 },
  ],
};
const small = [
  { assetId: 'nvda', weight: 35, reason: '' },
  { assetId: 'msft', weight: 30, reason: '' },
  { assetId: 'tsm', weight: 35, reason: '' },
];

test('a small move runs on its own', () => {
  assert.equal(decideRebalance({ ...base, proposed: small }).action, 'execute');
});

test('"ask me first" makes every move wait', () => {
  assert.equal(decideRebalance({ ...base, proposed: small, askEveryChange: true }).action, 'ask_user');
});

test('a move over the user limit asks first', () => {
  assert.equal(decideRebalance({ ...base, proposed: small, maxMovePct: 3 }).action, 'ask_user');
});

test('never-buy blocks adding a ruled-out kind of asset, but trimming it is fine', () => {
  const addsBtc = [{ assetId: 'nvda', weight: 35, reason: '' }, { assetId: 'msft', weight: 30, reason: '' }, { assetId: 'btc', weight: 35, reason: '' }];
  const d = decideRebalance({ ...base, proposed: addsBtc, neverBuy: ['Crypto'] });
  assert.equal(d.action, 'blocked');
  assert.ok(d.violations.some((v) => v.code === 'never_buy'));
  const trims = [{ assetId: 'nvda', weight: 35, reason: '' }, { assetId: 'msft', weight: 35, reason: '' }, { assetId: 'btc', weight: 30, reason: '' }];
  assert.equal(decideRebalance({ ...base, current: addsBtc, proposed: trims, neverBuy: ['Crypto'] }).action, 'execute');
});

test('a sharp daily drop pauses for the user', () => {
  const fell = [{ at: '2026-12-07T00:00:00Z', valueUsd: 1000 }, { at: '2026-12-07T11:00:00Z', valueUsd: 950 }];
  const d = decideRebalance({ ...base, values: fell, proposed: small, pauseOnDropPct: 4 });
  assert.equal(d.action, 'ask_user');
  assert.ok(d.violations.some((v) => v.code === 'drawdown_pause'));
});

test('exit rules: take profit, stop loss, and the hard stop wins', () => {
  const b = { investedUsd: 100, peakValueUsd: 130, protectGains: false };
  assert.equal(checkStops({ ...b, valueUsd: 126, takeProfitPct: 25 })?.kind, 'take_profit');
  assert.equal(checkStops({ ...b, valueUsd: 120, takeProfitPct: 25 }), null);
  assert.equal(checkStops({ ...b, valueUsd: 85, stopLossPct: 10 })?.kind, 'stop_loss');
  assert.equal(checkStops({ ...b, valueUsd: 150, takeProfitPct: 0 }), null);
  assert.equal(checkStops({ ...b, valueUsd: 65, stopLossPct: 10 })?.kind, 'hard_stop');
});

test('baskets: weights add to 100, none over the cap', () => {
  const w = toCappedWeights([10, 1, 1, 1]);
  assert.equal(w.reduce((a, b) => a + b, 0), 100);
  assert.ok(w.every((x) => x <= 35));
  assert.equal(validateBasket([{ assetId: 'nvda', weight: 50, reason: '' }, { assetId: 'msft', weight: 50, reason: '' }], allowlist).ok, false);
});
