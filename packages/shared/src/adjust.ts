import type { Asset, AssetClass, Holding } from './types';
import { RULES, moveSize, toCappedWeights, validateBasket } from './rules';

/**
 * "Ask the agent": turns a short request about one call ("less crypto", "add gold",
 * "make it safer") into a new basket. Rule-based for now, so it understands a small
 * set of phrasings and says so when it doesn't. Every result goes through
 * validateBasket, and the user still approves it before anything changes.
 */
export interface Adjustment {
  /** The proposed basket, or the current one when nothing changed. */
  holdings: Holding[];
  /** One or two sentences back to the user. */
  /** The proposal, as a question until it's applied ("Sell Cameco (24%) and buy Gold with it?"). */
  reply: string;
  /** What was done, once applied: the History line ("Sold Cameco, bought Gold · 24%"). */
  done?: string;
  changed: boolean;
  /** Share of the basket that would move (0-100). */
  movePct: number;
  /** A follow-up the user can send with one tap, when the reply offers one ("Add gold"). */
  offer?: string;
}

const CLASS_WORDS: [RegExp, AssetClass, string][] = [
  [/\bcrypto|coins?\b/, 'Crypto', 'crypto'],
  [/\bpredictions?|prediction markets?|bets?\b/, 'Prediction', 'predictions'],
  [/\bcommodit(y|ies)\b/, 'Commodity', 'commodities'],
  [/\bstocks?|shares|equit(y|ies)\b/, 'Stock', 'stocks'],
];
const REMOVE = /\b(remove|drop|sell|get rid of|no more|no|exit|ditch|without)\b/;
const DOWN = /\b(less|cut|reduce|trim|lower|fewer|smaller|shrink)\b/;
const UP = /\b(more|add|increase|boost|buy|raise|bigger|grow|include)\b/;
const SAFER = /\b(safer|safe|less risk|less risky|lower risk|conservative|calmer|defensive|protect)\b/;
const BOLDER = /\b(bolder|riskier|more risk|aggressive|spicier|go big)\b/;
const STEP = 10;
/** "…into gold", "…for gold", "put it in gold", "swap Cameco for gold": where freed money should go. */
const INTO = /\b(into|in|to|for|with|buy|add)\s+([a-z0-9-]+(?:\s+[a-z0-9-]+)?)/;

type W = { assetId: string; weight: number; reason: string };

export function adjustBasket(
  request: string,
  current: Holding[],
  allowlist: Asset[],
  opts: { neverBuy?: AssetClass[] } = {},
): Adjustment {
  const text = ` ${request.toLowerCase().replace(/[^a-z0-9%\s-]/g, ' ')} `;
  // Whatever the call already holds is allowed to stay, even if it isn't in today's
  // market list (live prediction markets come and go from it).
  allowlist = [...allowlist, ...current.filter((h) => !allowlist.some((a) => a.id === h.assetId)).map((h) => heldAsset(h.assetId))];
  const byId = new Map(allowlist.map((a) => [a.id, a]));
  const cls = (id: string) => byId.get(id)?.class;
  const name = (id: string) => byId.get(id)?.name ?? id;
  const w: W[] = current.map((h) => ({ ...h }));
  const same = (reply: string): Adjustment => ({ holdings: current, reply, changed: false, movePct: 0 });

  const asset = findAsset(text, allowlist, current);
  const klass = CLASS_WORDS.find(([re]) => re.test(text));
  const blocked = (a: Asset) => opts.neverBuy?.includes(a.class);
  let said = '';
  let log = '';
  let offer: string | undefined;
  let settle: ((next: Holding[]) => void) | undefined;
  const pct = (n: number) => `${Math.round(n)}%`;

  const addTo = (a: Asset, pts: number): string | null => {
    const held = w.find((h) => h.assetId === a.id);
    if (held) {
      held.weight += pts;
      return null;
    }
    if (blocked(a)) return `${a.name} is on your never-buy list.`;
    if (w.length >= RULES.maxHoldings) return `This call already has ${RULES.maxHoldings} holdings, the most it can hold. Remove one first.`;
    w.push({ assetId: a.id, weight: pts, reason: 'Added because you asked' });
    return null;
  };
  const scale = (pick: (h: W) => boolean, f: number) => w.filter(pick).forEach((h) => (h.weight *= f));

  if (SAFER.test(text)) {
    const risky = w.filter((h) => cls(h.assetId) === 'Crypto' || cls(h.assetId) === 'Prediction');
    const from = risky.length ? risky : [w.reduce((a, b) => (b.weight > a.weight ? b : a))];
    const taken = from.reduce((s, h) => s + Math.min(h.weight / 2, STEP), 0);
    from.forEach((h) => (h.weight -= Math.min(h.weight / 2, STEP)));
    const gold = byId.get('gold');
    const err = gold ? addTo(gold, taken) : 'Gold isn’t available right now.';
    if (err) return same(err);
    const names = list(from.map((h) => name(h.assetId)));
    said = `Move ${pct(taken)} from ${names} into gold?`;
    log = `Moved ${pct(taken)} from ${names} into gold`;
  } else if (BOLDER.test(text)) {
    const calm = w.filter((h) => ['Commodity', 'Currency'].includes(cls(h.assetId) ?? ''));
    if (!calm.length) return same('It’s already all in stocks and crypto. Name something to add, like “add Solana”.');
    const taken = calm.reduce((s, h) => s + h.weight / 2, 0);
    scale((h) => calm.includes(h), 0.5);
    const growth = w.filter((h) => !calm.includes(h) && cls(h.assetId) !== 'Prediction');
    if (!growth.length) return same('Nothing here to lean into. Name something to add.');
    growth.forEach((h) => (h.weight += taken / growth.length));
    const names = list(calm.map((h) => name(h.assetId)));
    said = `Halve ${names} and spread ${pct(taken)} across the rest?`;
    log = `Halved ${names}, spread across the rest · ${pct(taken)}`;
  } else if (asset && (REMOVE.test(text) || DOWN.test(text))) {
    const held = w.find((h) => h.assetId === asset.id);
    if (!held) return same(`This call doesn’t hold ${asset.name}.`);
    const all = REMOVE.test(text);
    const freed = all ? held.weight : held.weight / 2;
    // Selling frees its slot before anything new comes in.
    if (all) w.splice(w.indexOf(held), 1);
    else held.weight -= freed;
    const sell = `${all ? 'Sell' : 'Sell half of'} ${asset.name} (${pct(freed)})`;
    const sold = `${all ? 'Sold' : 'Sold half of'} ${asset.name}`;
    const spread = (why = '') => {
      said = `${why}${sell} and spread it across the rest${why ? ' instead' : ''}?`;
      log = `${sold}, spread across the rest · ${pct(freed)}`;
    };
    // "…and put it in gold": the money goes where they asked. When it can't, the reply's
    // first words say why, never a quiet change of plan.
    const into = destination(text, asset, allowlist);
    if (into?.asset) {
      const err = addTo(into.asset, freed);
      if (err) {
        // Too many holdings: offer the other way to make room. Never-buy is their own rule, so no offer.
        if (!blocked(into.asset)) offer = `Sell ${name(w.reduce((a, b) => (b.weight < a.weight ? b : a)).assetId)} and put it in ${into.asset.name}`;
        spread(`${err} `);
      } else {
        said = `${sell} and buy ${into.asset.name} with it?`;
        log = `${sold}, bought ${into.asset.name} · ${pct(freed)}`;
      }
    } else if (into) spread(`I can’t buy “${into.word}” in a call. `);
    else spread();
  } else if (asset && (UP.test(text) || !klass)) {
    const err = addTo(asset, STEP);
    if (err) return same(err);
    // Worded once the weights settle (caps can make the step smaller than asked).
    settle = (n) => {
      const from = current.find((h) => h.assetId === asset.id)?.weight ?? 0;
      const to = n.find((h) => h.assetId === asset.id)?.weight ?? 0;
      said = from ? `Raise ${asset.name} from ${pct(from)} to ${pct(to)}?` : `Add ${asset.name} at ${pct(to)}?`;
      log = from ? `Raised ${asset.name} · ${pct(from)} → ${pct(to)}` : `Added ${asset.name} · ${pct(to)}`;
    };
  } else if (klass && (REMOVE.test(text) || DOWN.test(text))) {
    const [, c, word] = klass;
    const held = w.filter((h) => cls(h.assetId) === c);
    if (!held.length) return same(`There’s no ${word} in this call.`);
    const out = held.reduce((t, h) => t + h.weight, 0) * (REMOVE.test(text) ? 1 : 0.5);
    scale((h) => held.includes(h), REMOVE.test(text) ? 0 : 0.5);
    said = REMOVE.test(text) ? `Sell the ${word} (${pct(out)}) and spread it across the rest?` : `Halve the ${word} (${pct(out)} out)?`;
    log = `${REMOVE.test(text) ? `Sold the ${word}` : `Halved the ${word}`} · ${pct(out)}`;
  } else if (klass && UP.test(text)) {
    const [, c, word] = klass;
    if (opts.neverBuy?.includes(c)) return same(`${cap(word)} is on your never-buy list.`);
    const held = w.filter((h) => cls(h.assetId) === c);
    if (held.length) held.forEach((h) => (h.weight += STEP / held.length));
    else {
      const pick = allowlist.find((a) => a.class === c);
      if (!pick) return same(`No ${word} is available right now.`);
      const err = addTo(pick, STEP);
      if (err) return same(err);
    }
    said = `Add more ${word}?`;
    log = `Added more ${word}`;
  } else {
    return same('I can do things like “less crypto”, “add gold”, “sell Tesla” or “make it safer”. Try one of those.');
  }

  const kept = w.filter((h) => h.weight >= 0.5);
  if (kept.length < RULES.minHoldings) return same(`A call needs at least ${RULES.minHoldings} holdings, so I can’t take that out.`);
  const weights = toCappedWeights(kept.map((h) => h.weight));
  const next: Holding[] = kept.map((h, i) => ({ ...h, weight: weights[i] })).filter((h) => h.weight > 0);

  const check = validateBasket(next, allowlist);
  if (!check.ok) return same(`That would break a rule: ${check.violations[0].message}.`);
  settle?.(next);
  const movePct = moveSize(current, next);
  if (movePct === 0) return same('That’s already how it is. Nothing to change.');
  return { holdings: next, reply: said, done: log, changed: true, movePct, ...(offer && { offer }) };
}

/** Where the request moves money to ("…and put it in gold"): the asset named after "into", "in", "for"…, or the word it couldn't place. */
function destination(text: string, from: Asset, allowlist: Asset[]): { asset?: Asset; word: string } | undefined {
  // Only what comes after the sold asset is named: "I want to sell Cameco" has no destination.
  const named = [from.name, from.symbol].map((x) => text.indexOf(` ${x.toLowerCase()} `)).filter((i) => i >= 0);
  const m = INTO.exec(named.length ? text.slice(Math.min(...named) + 1) : text);
  if (!m) return undefined;
  const asset = findAsset(` ${m[2]} `, allowlist.filter((a) => a.id !== from.id), []);
  // "sell Tesla in this call" names no destination: only a word that isn't filler counts.
  if (!asset && /^(it|this|the|a|my|cash|here|there|call|full|all)\b/.test(m[2])) return undefined;
  return { asset, word: m[2].split(/\s+/)[0] };
}

/**
 * Why the agent wants to make a move, in one sentence, from the before and after.
 * Used on approvals and in the timeline so no change shows up unexplained.
 */
export function explainMove(from: Holding[], to: Holding[], name: (id: string) => string): string {
  const diffs = to
    .map((h) => ({ id: h.assetId, d: h.weight - (from.find((f) => f.assetId === h.assetId)?.weight ?? 0), w: h.weight }))
    .concat(from.filter((f) => !to.some((h) => h.assetId === f.assetId)).map((f) => ({ id: f.assetId, d: -f.weight, w: 0 })));
  const cut = diffs.filter((x) => x.d < 0).sort((a, b) => a.d - b.d)[0];
  const add = diffs.filter((x) => x.d > 0).sort((a, b) => b.d - a.d)[0];
  if (!cut || !add) return 'Small tidy-up to keep the weights where you set them.';
  const before = from.find((f) => f.assetId === cut.id)?.weight ?? 0;
  // Cash is a place to wait, not a holding to name.
  const into = add.id === 'usd' ? 'moving some into cash' : `adding to ${name(add.id)}`;
  return `${name(cut.id)} had grown to ${before}% of the call, so it’s taking some off and ${into}. Keeps one holding from carrying the whole call.`;
}

/** Stand-in for a held asset missing from the market list. Live prediction ids start with jp- or pm-. */
function heldAsset(id: string): Asset {
  const prediction = /^(jp|pm)-/.test(id);
  return { id, symbol: id.toUpperCase(), name: id, class: prediction ? 'Prediction' : 'Stock', price: 0, change24h: 0, tags: [] };
}

function findAsset(text: string, allowlist: Asset[], current: Holding[]): Asset | undefined {
  const held = new Set(current.map((h) => h.assetId));
  // Prefer what the call already holds, then longer names (so "bitcoin cash" beats "bitcoin").
  const ranked = [...allowlist].sort((a, b) => Number(held.has(b.id)) - Number(held.has(a.id)) || b.name.length - a.name.length);
  return ranked.find((a) => {
    const words = [a.symbol, a.name, ...(a.class === 'Prediction' ? [] : [a.name.split(/\s+/)[0]])].map((x) => x.toLowerCase().replace(/[^a-z0-9 ]/g, '')).filter((x) => x.length >= 3);
    return words.some((x) => text.includes(` ${x} `));
  });
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
