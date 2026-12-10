// The agent engine (src/agent.ts) and "Ask the agent" (src/adjust.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSETS, adjustBasket, alreadyDeclined, answerProposal, emptyAgentState, ideaAssetIds, newsTrigger, proposeFromNews, rememberRead, runAgent, scoreIdeas, watchCrossed } from '../src/index';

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

// News triggers: read sooner when something moves, not just once a day.
const read = (h: number, prices: Record<string, number>, valueUsd = 1000) => ({
  at: at(h).toISOString(),
  status: 'on_track' as const,
  summary: '',
  signals: [],
  prices,
  valueUsd,
});
const flat = { nvda: 100, msft: 100, gold: 100 };

test('news trigger: first read, then nothing until a day passes', () => {
  assert.equal(newsTrigger(emptyAgentState(), holdings, flat, at(0))?.scheduled, true);
  const st = { ...emptyAgentState(), news: read(0, flat), valueUsd: 1000 };
  assert.equal(newsTrigger(st, holdings, flat, at(10)), null);
  assert.equal(newsTrigger(st, holdings, flat, new Date(at(0).getTime() + 25 * 3_600_000))?.reason, 'Daily news check');
});

test('news trigger: a big move reads early, but not within 4 hours of the last read', () => {
  const st = { ...emptyAgentState(), news: read(0, flat), valueUsd: 1000 };
  const jump = { ...flat, nvda: 93 };
  assert.equal(newsTrigger(st, holdings, jump, at(2)), null);
  const t = newsTrigger(st, holdings, jump, at(5), (id) => id.toUpperCase());
  assert.equal(t?.scheduled, false);
  assert.match(t!.reason, /^NVDA −7\.0% since the last read/);
});

test('news trigger: the whole call moving 3% reads early', () => {
  const st = { ...emptyAgentState(), news: read(0, flat), valueUsd: 1035 };
  assert.match(newsTrigger(st, holdings, { nvda: 104, msft: 104, gold: 102 }, at(6))!.reason, /^Your call \+3\.5%/);
});

test('watch level: alerts once when crossed, then triggers a read', () => {
  const watch = { assetId: 'nvda', direction: 'below' as const, level: 95, why: 'Chip demand may be cooling.' };
  const state = { ...emptyAgentState(), news: read(0, flat), watch };
  const r1 = runAgent({ ...base, prices: { nvda: 94, msft: 100, gold: 100 }, now: at(5), state });
  assert.equal(r1.events.filter((e) => e.type === 'take.challenged').length, 1);
  assert.ok(r1.state.watch?.hitAt);
  const r2 = runAgent({ ...base, prices: { nvda: 93.5, msft: 100, gold: 100 }, now: at(6), state: r1.state });
  assert.equal(r2.events.filter((e) => e.type === 'take.challenged').length, 0);
  assert.match(newsTrigger(r2.state, holdings, { nvda: 93.5, msft: 100, gold: 100 }, at(6))!.reason, /crossed your warning level/);
});

test('watch level: not crossed, no alert', () => {
  const watch = { assetId: 'nvda', direction: 'below' as const, level: 95, why: 'x' };
  assert.equal(watchCrossed(watch, { nvda: 96 }), false);
  assert.equal(watchCrossed({ ...watch, direction: 'above', level: 110 }, { nvda: 111 }), true);
});

// The agent's own suggestions from reading the news: always asks, never trades on its own.
const priced: Record<string, number> = { nvda: 100, msft: 100, gold: 100, tsm: 100 };
const fromNews = (state = emptyAgentState(), autopilot = ap, s = { why: 'Chip orders slowed in November.', holdings: [{ assetId: 'nvda', weight: 30 }, { assetId: 'msft', weight: 35 }, { assetId: 'gold', weight: 35 }] }) =>
  proposeFromNews({ takeId: 't', status: 'live', holdings, autopilot, allowlist: ASSETS, prices: priced, now: at(9), state, suggest: s });

test('news suggestion: asks first even when moves would run on their own', () => {
  const r = fromNews(emptyAgentState(), { ...ap, askBeforeBigMoves: false });
  assert.ok(r);
  assert.equal(r.result.events[0].type, 'rebalance.approval_requested');
  assert.equal(r.result.state.pending?.source, 'news');
  assert.deepEqual(r.result.state.pending?.to.map((h) => h.weight), [30, 35, 35]);
});

test('news suggestion: approving executes the new mix', () => {
  const r = fromNews()!;
  const p = r.result.state.pending!;
  const done = answerProposal({ takeId: 't', holdings: p.to, prices: { nvda: 100, msft: 100, gold: 100 }, now: at(10), state: r.result.state }, p.id, true);
  assert.ok(!('error' in done));
  assert.ok(done.events.some((e) => e.type === 'rebalance.executed'));
});

test('news suggestion: skipped while another change waits, after a no, or when rules say no', () => {
  const waiting = fromNews()!.result.state;
  assert.equal(fromNews(waiting), null);
  assert.equal(fromNews({ ...emptyAgentState(), quietUntil: at(20).toISOString() }), null);
  // Over the 35% cap: the rules engine blocks it.
  assert.equal(fromNews(emptyAgentState(), ap, { why: 'x', holdings: [{ assetId: 'nvda', weight: 50 }, { assetId: 'msft', weight: 25 }, { assetId: 'gold', weight: 25 }] }), null);
});

// Memory: past reads, and suggestions the owner turned down.
test('memory: keeps the last 5 reads', () => {
  let st = emptyAgentState();
  for (let h = 0; h < 7; h++) st = rememberRead(st, { at: at(h).toISOString(), status: 'on_track', summary: `read ${h}` });
  assert.deepEqual(st.memory!.reads.map((r) => r.summary), ['read 2', 'read 3', 'read 4', 'read 5', 'read 6']);
});

test('memory: a declined suggestion is remembered and not asked again for two weeks', () => {
  const asked = fromNews()!.result.state;
  const p = asked.pending!;
  const no = answerProposal({ takeId: 't', holdings, prices: {}, now: at(10), state: asked }, p.id, false);
  assert.ok(!('error' in no));
  assert.equal(no.state.memory?.declined.length, 1);
  // After the quiet day, the same idea (or nearly) stays dropped; a clearly different one can still be asked.
  const later = { ...no.state, quietUntil: undefined };
  const same = proposeFromNews({ takeId: 't', status: 'live', holdings, autopilot: ap, allowlist: ASSETS, prices: priced, now: new Date(at(10).getTime() + 3 * 86_400_000), state: later, suggest: { why: 'again', holdings: [{ assetId: 'nvda', weight: 31 }, { assetId: 'msft', weight: 34 }, { assetId: 'gold', weight: 35 }] } });
  assert.equal(same, null);
  const other = proposeFromNews({ takeId: 't', status: 'live', holdings, autopilot: ap, allowlist: ASSETS, prices: priced, now: new Date(at(10).getTime() + 3 * 86_400_000), state: later, suggest: { why: 'new', holdings: [{ assetId: 'nvda', weight: 35 }, { assetId: 'msft', weight: 30 }, { assetId: 'gold', weight: 35 }] } });
  assert.ok(other);
  assert.equal(alreadyDeclined(later, [{ assetId: 'nvda', weight: 30 }, { assetId: 'msft', weight: 35 }, { assetId: 'gold', weight: 35 }], new Date(at(10).getTime() + 15 * 86_400_000)), false);
});

// New holdings, and learning from how its ideas did.
const addTsmc = { why: 'TSMC makes the chips for both and just raised its forecast.', holdings: [{ assetId: 'nvda', weight: 25 }, { assetId: 'msft', weight: 25 }, { assetId: 'gold', weight: 25 }, { assetId: 'tsm', weight: 25, reason: 'Makes the chips behind this call.' }] };
const day = 86_400_000;

test('news suggestion: can add a new holding, with its reason', () => {
  const r = proposeFromNews({ takeId: 't', status: 'live', holdings, autopilot: ap, allowlist: ASSETS, prices: priced, now: at(9), state: emptyAgentState(), suggest: addTsmc, name: (id) => (id === 'tsm' ? 'TSMC' : id) })!;
  assert.ok(r);
  assert.match(r.line, /^Suggested adding TSMC/);
  assert.equal(r.result.state.pending?.to.find((h) => h.assetId === 'tsm')?.reason, 'Makes the chips behind this call.');
  const ev = r.result.events[0];
  assert.equal(ev.type === 'rebalance.approval_requested' && ev.names?.tsm, 'TSMC');
});

test('news suggestion: a new holding without a live price is not asked', () => {
  const { tsm: _, ...noTsm } = priced;
  assert.equal(proposeFromNews({ takeId: 't', status: 'live', holdings, autopilot: ap, allowlist: ASSETS, prices: noTsm, now: at(9), state: emptyAgentState(), suggest: addTsmc }), null);
});

test('ideas: recorded with prices, answered, then scored after two days', () => {
  const asked = proposeFromNews({ takeId: 't', status: 'live', holdings, autopilot: ap, allowlist: ASSETS, prices: priced, now: at(9), state: emptyAgentState(), suggest: addTsmc })!.result.state;
  assert.equal(asked.memory?.ideas?.length, 1);
  const p = asked.pending!;
  const no = answerProposal({ takeId: 't', holdings, prices: {}, now: at(10), state: asked }, p.id, false);
  assert.ok(!('error' in no));
  assert.equal(no.state.memory?.ideas?.[0].answer, 'no');
  // TSMC up 10%, the rest flat: the new mix would have done +2.5 pts better.
  const later = { nvda: 100, msft: 100, gold: 100, tsm: 110 };
  assert.equal(scoreIdeas(no.state, later, new Date(at(9).getTime() + day)).memory?.ideas?.[0].edgePts, undefined);
  const scored = scoreIdeas(no.state, later, new Date(at(9).getTime() + 3 * day));
  assert.equal(scored.memory?.ideas?.[0].edgePts, 2.5);
  assert.deepEqual({ scored: scored.memory?.record?.scored, helped: scored.memory?.record?.helped }, { scored: 1, helped: 1 });
  assert.deepEqual(ideaAssetIds(no.state).sort(), ['gold', 'msft', 'nvda', 'tsm']);
});
