// Real USDC balance of a Solana address, read straight from the chain.
// Ported from topblock's lib/solana.ts: one batched JSON-RPC call (token
// accounts + SOL), backoff on 429, and a fallback to single calls when an RPC
// refuses batches. Uses only fetch, so it runs on Workers and Node alike.
import { USDC_MINT } from '../shared.js';

const USDC_DECIMALS = 6;
const RPC_URL = () => process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';

type RpcCall = { method: string; params: unknown[] };
type RpcReply = { result?: unknown; error?: { message?: string } };

/** A Solana address: base58, 32–44 chars. Checked before it reaches the RPC. */
export const isSolanaAddress = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);

async function post(body: unknown): Promise<Response> {
  let res: Response | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(RPC_URL(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status !== 429) return res;
    // Public RPCs rate-limit hard; back off instead of hammering them.
    await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
  }
  return res!;
}

async function rpcOne(call: RpcCall): Promise<unknown> {
  const res = await post({ jsonrpc: '2.0', id: 1, ...call });
  if (!res.ok) throw new Error(`RPC ${call.method} failed: ${res.status}`);
  const json = (await res.json()) as RpcReply;
  if (json.error) throw new Error(json.error.message ?? `RPC ${call.method} error`);
  return json.result;
}

/** Several calls in one request; falls back to one-by-one when batching is refused. */
async function rpcBatch(calls: RpcCall[]): Promise<unknown[]> {
  const res = await post(calls.map((c, id) => ({ jsonrpc: '2.0', id, ...c })));
  if (res.status === 403 || res.status === 400) return Promise.all(calls.map(rpcOne));
  if (!res.ok) throw new Error(`RPC batch failed: ${res.status}`);
  const json = (await res.json()) as RpcReply | (RpcReply & { id: number })[];
  // Some RPCs answer a batch with a single error object instead of an array.
  if (!Array.isArray(json)) return Promise.all(calls.map(rpcOne));
  const byId = new Map(json.map((r) => [r.id, r]));
  return calls.map((c, id) => {
    const r = byId.get(id);
    if (!r || r.error) throw new Error(r?.error?.message ?? `RPC ${c.method} missing`);
    return r.result;
  });
}

export interface Balances {
  usdc: number;
  lamports: number;
}

const cache = new Map<string, { at: number; value: Promise<Balances> }>();
const TTL = 3000;

export function depositBalances(address: string): Promise<Balances> {
  const hit = cache.get(address);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const value = (async () => {
    const [tokenAccounts, lamports] = await rpcBatch([
      {
        method: 'getTokenAccountsByOwner',
        params: [address, { mint: USDC_MINT }, { encoding: 'jsonParsed', commitment: 'confirmed' }],
      },
      { method: 'getBalance', params: [address, { commitment: 'confirmed' }] },
    ]);

    type TokenAccount = { account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } };
    const accounts = ((tokenAccounts as { value?: TokenAccount[] })?.value ?? []) as TokenAccount[];
    const units = accounts.reduce((sum, a) => sum + BigInt(a.account.data.parsed.info.tokenAmount.amount), BigInt(0));

    return {
      usdc: Number(units) / 10 ** USDC_DECIMALS,
      lamports: Number((lamports as { value?: number })?.value ?? 0),
    };
  })();

  cache.set(address, { at: Date.now(), value });
  // A failed read must not be cached as the answer for the next three seconds.
  value.catch(() => cache.delete(address));
  return value;
}
