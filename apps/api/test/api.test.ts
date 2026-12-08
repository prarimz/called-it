// API routes that work without sign-in or network (in-memory KV in local runs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { site } from '../src/site';
import { kv } from '../src/store';
import { claimHandle, syncFeed } from '../src/profile';
import { readLink, LinkError } from '../src/ai/fromLink';

const post = (path: string, body: unknown) => site.request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('handles are unique and stick once claimed', async () => {
  const store = kv(undefined);
  assert.equal(await claimHandle(store, 'u1', 'Alex'), 'alex');
  assert.equal(await claimHandle(store, 'u2', 'alex'), 'alex2');
  assert.equal(await claimHandle(store, 'u1', 'other'), 'alex');
});

test('the public feed lists live calls, never copies or owner ids', async () => {
  const store = kv(undefined);
  const t = { ownerId: 'u1', authorHandle: 'alex', authorName: 'A', text: 'x', portfolio: { holdings: [] }, investedUsd: 1, valueUsd: 1, history: [], createdAt: '', resolvesAt: '', copies: 0, updatedAt: '' };
  await store.put('take:f1', JSON.stringify({ ...t, id: 'f1', status: 'live' }));
  await store.put('take:f2', JSON.stringify({ ...t, id: 'f2', status: 'live', copiedFromId: 'x' }));
  await syncFeed(store, { ...t, id: 'f1', status: 'live' } as never);
  await syncFeed(store, { ...t, id: 'f2', status: 'live', copiedFromId: 'x' } as never);
  const feed = (await (await site.request('/api/feed')).json()) as { takes: { id: string; ownerId?: string }[] };
  assert.ok(feed.takes.some((x) => x.id === 'f1'));
  assert.ok(!feed.takes.some((x) => x.id === 'f2'));
  assert.ok(feed.takes.every((x) => x.ownerId === undefined));
});

test('signed-in routes turn away anonymous requests', async () => {
  assert.equal((await post('/api/takes/t1/comments', { text: 'hi', handle: 'x' })).status, 401);
  assert.equal((await site.request('/api/my/cash')).status, 401);
  assert.equal((await post('/api/my/profile', { handle: 'x' })).status, 401);
});

test('reading a link refuses local and private addresses', async () => {
  await assert.rejects(readLink('http://localhost:3000/x'), LinkError);
  await assert.rejects(readLink('http://127.0.0.1/x'), LinkError);
  await assert.rejects(readLink('ftp://example.com'), LinkError);
});

test('MCP: initialize and tools/list, GET is refused', async () => {
  const init = (await (await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).json()) as { result: { serverInfo: { name: string } } };
  assert.equal(init.result.serverInfo.name, 'foresia');
  const list = (await (await post('/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()) as { result: { tools: { name: string }[] } };
  assert.deepEqual(list.result.tools.map((t) => t.name).sort(), ['draft_call', 'get_call', 'list_markets']);
  assert.equal((await site.request('/mcp')).status, 405);
});

test('telemetry: counts events per day, keeps errors, summary needs the token', async () => {
  process.env.ADMIN_TOKEN = 'test-token';
  assert.equal((await post('/api/t/events', { events: [{ name: 'call_built' }, { name: 'screen', path: '/take/me-123?x=1' }, { name: 'Bad Name!' }] })).status, 204);
  assert.equal((await post('/api/t/error', { message: 'boom', stack: 'at x', path: '/home' })).status, 204);
  assert.equal((await site.request('/api/t/summary')).status, 404);
  const sum = (await (await site.request('/api/t/summary?days=1', { headers: { 'x-admin-token': 'test-token' } })).json()) as { days: Record<string, Record<string, number>>; errors: { message: string }[] };
  const day = Object.values(sum.days)[0];
  assert.equal(day.call_built, 1);
  assert.equal(day['screen:/take/:id'], 1);
  assert.ok(!Object.keys(day).some((k) => k.includes('Bad')));
  assert.equal(sum.errors[0].message, 'boom');
});
