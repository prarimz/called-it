// The agent's daily news check: is the call playing out? The model reads recent news (web search)
// and the holdings' moves since the take was made, then returns a status and
// a few concrete findings. Run once a day per call from agentRuns.ts (capped per run and per day).
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { assetById } from '../shared.js';

const MODEL = 'claude-opus-5-5';
const MAX_TURNS = 4;

const Check = z.object({
  status: z.enum(['on_track', 'watching', 'at_risk']),
  /** One plain sentence on how the take is doing. */
  summary: z.string(),
  /** 2-4 specific findings: good = supports the take, false = cuts against it. */
  signals: z.array(z.object({ good: z.boolean(), text: z.string() })),
  /** One price level that would show the take going wrong, checked for free every 30 minutes. */
  watch: z
    .object({
      assetId: z.string(),
      direction: z.enum(['above', 'below']),
      level: z.number(),
      why: z.string(),
    })
    .nullable(),
});
export type TakeCheck = z.infer<typeof Check> & { at: string };

const SYSTEM = `You check whether someone's investment take is playing out.
Use web search for recent, specific news (last few weeks) about the companies, sectors and events in the take. Then judge:
- on_track: the facts mostly support the take.
- watching: mixed, or too early to tell.
- at_risk: real evidence against it, or its "wrong if" condition is close to happening.
Write for a non-investor: plain words, no jargon, no tickers in sentences, no price predictions, no advice to buy or sell.
summary: one short sentence, under 25 words. signals: 2-4 short, concrete findings (each under 18 words), mixing good and bad where honest. Mention dates or numbers when you have them.
watch: pick ONE holding and a price level that, if crossed, would be a real sign the take is going wrong (use the "wrong if" and what you found). Use the holding's id exactly as given and a level near enough to matter (roughly 5-20% from the price now; for prediction markets, prices are chances from 0 to 1). why: one plain sentence under 16 words saying what crossing it would mean. Use null if no single price fits.`;

export async function checkTake(
  client: Anthropic,
  input: { title?: string; text: string; falsifier?: string; holdings: { assetId: string; weight: number; theme?: string }[]; moves: Record<string, number>; prices?: Record<string, number> },
): Promise<TakeCheck> {
  const lines = input.holdings.map((h) => {
    const name = assetById(h.assetId)?.name ?? h.assetId;
    const mv = input.moves[h.assetId];
    const now = input.prices?.[h.assetId];
    return `- ${name} [id: ${h.assetId}] (${h.weight}%${h.theme ? `, ${h.theme}` : ''})${now ? `, price now ${now}` : ''}${mv !== undefined ? `: ${mv >= 0 ? '+' : ''}${mv.toFixed(1)}% since the take was made` : ''}`;
  });
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: 'user',
      content: `Take${input.title ? ` "${input.title}"` : ''}: ${input.text}\nWrong if: ${input.falsifier ?? 'not stated'}\nHoldings:\n${lines.join('\n')}\n\nIs it playing out?`,
    },
  ];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: zodOutputFormat(Check) },
      // Basic search: the dynamic-filtering version failed inside this structured-output call.
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }],
      system: SYSTEM,
      messages,
    });
    for (const b of response.content) {
      if (b.type === 'web_search_tool_result') {
        const c = b.content as unknown;
        if (!Array.isArray(c)) console.warn('check: web search error', JSON.stringify(c));
      }
    }
    if (response.stop_reason === 'refusal') throw new Error('refused');
    // A long search can pause the turn; send it back to let the model finish.
    if (response.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: response.content });
      continue;
    }
    const out = response.parsed_output;
    if (!out) throw new Error('no check');
    return { ...out, signals: out.signals.slice(0, 4), watch: saneWatch(out.watch, input), at: new Date().toISOString() };
  }
  throw new Error('check did not finish');
}

/** Keep a watch level only if it names a holding and sits on the right side of today's price, within reason. */
function saneWatch(w: TakeCheck['watch'], input: { holdings: { assetId: string }[]; prices?: Record<string, number> }): TakeCheck['watch'] {
  if (!w || !input.holdings.some((h) => h.assetId === w.assetId)) return null;
  const p = input.prices?.[w.assetId];
  if (!p || !(p > 0) || !(w.level > 0)) return null;
  const gap = (w.level - p) / p;
  if (w.direction === 'below' ? gap >= 0 : gap <= 0) return null;
  if (!/^(jp|pm)-/.test(w.assetId) && Math.abs(gap) > 0.35) return null;
  return { ...w, why: w.why.trim().slice(0, 140) };
}
