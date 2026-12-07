import { Anthropic } from '@anthropic-ai/sdk';
import { z } from 'zod';
import {
  RULES,
  TRADEABLE,
  searchAssets,
  validateBasket,
  type Asset,
  type Horizon,
  type Risk,
  type TakePortfolio,
} from '../shared.js';
import { getAllLivePrices } from '../market/prices.js';
import { searchJupPredictions } from '../market/jupPredict.js';

const MODEL = 'claude-opus-5-5';
const MAX_TURNS = 10;

const SYSTEM = `You build investment portfolios for "Foresia", an app where everyday people invest in an idea, not an asset.

The user writes what they believe will happen. You turn it into a small basket of holdings that does well if they are right.
Some users write a one-liner; others write a detailed thesis with their own reasoning, sectors or names. When they give detail, follow their reasoning and favor the specific plays they name (if they are in the allowlist) rather than replacing it with your own view.

How to work:
1. Use search_assets with a few different keyword queries to find what moves if the take is right. It only returns assets users can buy today, so the best pure play may be missing; use the closest available ones (for example a big tech company that is signing power deals instead of a utility).
2. You may ONLY pick assets returned by search_assets; nothing else can be bought.
3. Use search_predictions to find live prediction markets (Yes/No questions) about the take. A Yes position pays $1 if it happens and $0 if not, so it is the most direct bet on a specific event. You may include up to ${RULES.maxPredictionWeight}% in total across prediction markets, only ids returned by search_predictions, and only ones that close within or near the user's time frame. Use them when a clear Yes/No question matches the take; skip them when the take is broad. Their odds can also sharpen the thesis or the falsifier.
4. Optionally use get_price to check live prices and how an asset moved in the last day.
5. Call submit_portfolio exactly once with your final answer. If it comes back with rule violations, fix them and call submit_portfolio again.

Portfolio rules (enforced by code; breaking them gets your answer rejected):
- ${RULES.minHoldings} to ${RULES.maxHoldings} holdings, each a different asset.
- Weights are whole-number percents that add up to exactly ${RULES.totalWeight}.
- No single holding above ${RULES.maxHoldingWeight}%.
- Keep a cash reserve as a holding with assetId "usd" (US dollar cash; always available, no need to search for it): Steady 15-20%, Balanced about 10%, Bold 0-5% (leave it out at 0). Autopilot uses it to buy dips.

Match the user's boldness:
- Steady: favor broad stocks, gold and cash-like currencies; at most a small slice of crypto; spread weights evenly.
- Balanced: mostly direct plays on the idea, plus one or two steadier holdings.
- Bold: concentrate on the most direct plays; crypto is fine.

Writing (users see all of this):
- idea: 3-5 short sentences making the full case for the take in plain words: what is changing, who wins and why, and what has to go right. Written to the person who made the take ("you"), no hype, no promises of returns.
- title: a 2-5 word headline for the take in Title Case, like a magazine headline ("Peptides End Obesity", "The Grid Is the Bottleneck"). No quotes, no ending period.
- theme (per holding): a short plain group name (1-3 words, sentence case) for why it is in the basket, e.g. "Power producers", "Uranium", "Grid metals". Use 2-4 themes in total; several holdings can share a theme. The cash holding's theme is always "Cash".
- thesis: 1-2 short sentences in plain English that restate the take as an investable idea and say why this basket fits. Mention the time horizon.
- falsifier: one concrete, checkable thing that would show the take is wrong within the horizon.
- reason (per holding): one short sentence on why it is in the basket.
- Plain words a non-investor understands. Never use these words: wallet, chain, blockchain, gas, token, DeFi, on-chain. Call crypto assets by name (Bitcoin, Ethereum, Solana).
- No price predictions or promises of returns.
- Never mention what is not available to buy or how the asset list works; just explain why each holding fits the take.`;

const SubmitInput = z.object({
  title: z.string().min(3).max(60),
  idea: z.string().min(20).max(900),
  thesis: z.string().min(10).max(400),
  falsifier: z.string().min(10).max(300),
  holdings: z
    .array(z.object({ assetId: z.string(), weight: z.number().int(), reason: z.string().min(3).max(200), theme: z.string().min(1).max(40) }))
    .min(1)
    .max(12),
});

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'search_assets',
    description:
      'Search the allowlist of assets users can invest in: about 100 US stocks and ETFs (tokenized), plus crypto, gold and currencies. Most stocks are tagged only by ticker and company name, so search by ticker or company ("OKLO", "Palantir", "uranium ETF") as well as by theme ("nuclear power", "inflation gold"). Returns id, name, class and tags. Only assets returned here can go in a portfolio.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Keywords describing what to look for' } },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'search_predictions',
    description:
      'Look up live prediction markets (Yes/No questions about future events, e.g. "Fed rate cut", "US recession 2027"). Returns ids, the question, the Yes odds and the closing date. These ids can go in the basket (Yes positions), within the prediction cap.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Short keywords for the event' } },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_price',
    description: 'Get the live price and 24h change for an asset id from search_assets or search_predictions.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: { assetId: { type: 'string' } },
      required: ['assetId'],
      additionalProperties: false,
    },
  },
  {
    name: 'submit_portfolio',
    description:
      'Submit the final portfolio. Call this once you have chosen holdings. The rules engine checks it; if it returns violations, fix them and submit again.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        idea: { type: 'string' },
        thesis: { type: 'string' },
        falsifier: { type: 'string' },
        holdings: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              assetId: { type: 'string' },
              weight: { type: 'integer' },
              reason: { type: 'string' },
              theme: { type: 'string' },
            },
            required: ['assetId', 'weight', 'reason', 'theme'],
            additionalProperties: false,
          },
        },
      },
      required: ['title', 'idea', 'thesis', 'falsifier', 'holdings'],
      additionalProperties: false,
    },
  },
];

export class TakeError extends Error {
  constructor(message: string, readonly code: 'refused' | 'no_portfolio' | 'upstream') {
    super(message);
  }
}

/** Per-request state: which assets the model has been shown. */
interface Ctx {
  found: Map<string, Asset>;
  /** Everything a basket may hold: curated table plus liquid xStocks. */
  pool: Asset[];
}

async function runTool(ctx: Ctx, name: string, input: unknown): Promise<string> {
  if (name === 'search_predictions') {
    const { query } = input as { query: string };
    const hits = await searchJupPredictions(query);
    for (const a of hits) ctx.found.set(a.id, a);
    if (hits.length === 0) return JSON.stringify({ results: [], note: 'No open markets matched.' });
    return JSON.stringify({
      results: hits.map((a) => ({ id: a.id, question: a.name, oddsYes: Math.round(a.price * 100) / 100, closes: a.source?.jupPrediction?.closeTime.slice(0, 10) })),
    });
  }
  if (name === 'search_assets') {
    const { query } = input as { query: string };
    const hits = searchAssets(query, 10, ctx.pool);
    for (const a of hits) ctx.found.set(a.id, a);
    if (hits.length === 0) return JSON.stringify({ results: [], note: 'No matches. Try broader or different keywords.' });
    return JSON.stringify({ results: hits.map((a) => ({ id: a.id, name: a.name, class: a.class, tags: a.tags })) });
  }
  if (name === 'get_price') {
    const { assetId } = input as { assetId: string };
    const a = ctx.found.get(assetId) ?? ctx.pool.find((x) => x.id === assetId);
    if (!a) throw new Error(`Unknown asset id "${assetId}". Use an id from search_assets.`);
    if (a.class === 'Prediction') return JSON.stringify({ id: a.id, oddsYes: a.price, change24hPct: round(a.change24h) });
    const live = (await getAllLivePrices([a])).get(a.id);
    if (!live) return JSON.stringify({ id: a.id, price: a.price, note: 'Live price unavailable; this is the last known price.' });
    return JSON.stringify({ id: a.id, price: round(live.price, 4), change24hPct: live.change24h === null ? null : round(live.change24h), marketClosed: live.stale });
  }
  throw new Error(`Unknown tool ${name}`);
}

const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

export async function generateTake(client: Anthropic, text: string, horizon: Horizon, risk: Risk, chat?: { question: string; answer: string }, pool: Asset[] = TRADEABLE): Promise<TakePortfolio> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: `My take: "${text}"\nBy when: ${horizon}\nHow bold: ${risk}${chat ? `\nYou asked: ${chat.question}\nMy answer: ${chat.answer}` : ''}\n\nBuild my portfolio.`,
    },
  ];

  const ctx: Ctx = { found: new Map(), pool };

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'medium' },
      system: SYSTEM,
      tools: TOOLS,
      messages,
    });

    if (response.stop_reason === 'refusal') {
      throw new TakeError('We can’t build a portfolio for that take. Try rephrasing it as something you think will happen.', 'refused');
    }

    messages.push({ role: 'assistant', content: response.content });

    if (response.stop_reason === 'pause_turn') continue;
    if (response.stop_reason === 'max_tokens') throw new TakeError('The answer ran too long', 'upstream');

    const toolUses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
    if (toolUses.length === 0) {
      // Ended without submitting: nudge once more.
      messages.push({ role: 'user', content: 'Please call submit_portfolio with your final portfolio.' });
      continue;
    }

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    let accepted: TakePortfolio | null = null;

    for (const tu of toolUses) {
      if (tu.name === 'submit_portfolio') {
        const parsed = SubmitInput.safeParse(tu.input);
        if (!parsed.success) {
          results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: true, content: `Invalid input: ${parsed.error.message}` });
          continue;
        }
        // Allowlist = assets that can be bought today.
        const predictions = [...ctx.found.values()].filter((a) => a.class === 'Prediction');
        const check = validateBasket(parsed.data.holdings, [...pool, ...predictions]);
        if (!check.ok) {
          results.push({
            type: 'tool_result',
            tool_use_id: tu.id,
            is_error: true,
            content: `Rejected by the rules engine. Fix these and submit again:\n- ${check.errors.join('\n- ')}`,
          });
          continue;
        }
        accepted = {
          title: parsed.data.title.replace(/^["“]|["”.]$/g, '').trim(),
          idea: parsed.data.idea,
          ...(chat ? { chat } : {}),
          thesis: parsed.data.thesis,
          falsifier: parsed.data.falsifier,
          horizon,
          risk,
          holdings: [...parsed.data.holdings].sort((a, b) => b.weight - a.weight),
        };
        // Ship details of holdings outside the curated table (xStocks) so the app can show them.
        const extra = accepted.holdings.map((h) => ctx.found.get(h.assetId) ?? pool.find((a) => a.id === h.assetId)).filter((a): a is Asset => Boolean(a) && !TRADEABLE.some((t) => t.id === a!.id));
        if (extra.length) accepted.assets = extra.map(({ source, ...rest }) => ({ ...rest, source: source?.mint ? { mint: source.mint, decimals: source.decimals } : source?.jupPrediction ? { jupPrediction: source.jupPrediction } : undefined }));
        results.push({ type: 'tool_result', tool_use_id: tu.id, content: 'Accepted.' });
        continue;
      }
      try {
        results.push({ type: 'tool_result', tool_use_id: tu.id, content: await runTool(ctx, tu.name, tu.input) });
      } catch (e) {
        results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: true, content: (e as Error).message });
      }
    }

    if (accepted) return accepted;
    messages.push({ role: 'user', content: results });
  }

  throw new TakeError('Couldn’t settle on a portfolio. Try again or add more detail to your take.', 'no_portfolio');
}
