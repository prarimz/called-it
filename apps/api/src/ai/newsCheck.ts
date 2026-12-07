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
});
export type TakeCheck = z.infer<typeof Check> & { at: string };

const SYSTEM = `You check whether someone's investment take is playing out.
Use web search for recent, specific news (last few weeks) about the companies, sectors and events in the take. Then judge:
- on_track: the facts mostly support the take.
- watching: mixed, or too early to tell.
- at_risk: real evidence against it, or its "wrong if" condition is close to happening.
Write for a non-investor: plain words, no jargon, no tickers in sentences, no price predictions, no advice to buy or sell.
summary: one short sentence, under 25 words. signals: 2-4 short, concrete findings (each under 18 words), mixing good and bad where honest. Mention dates or numbers when you have them.`;

export async function checkTake(
  client: Anthropic,
  input: { title?: string; text: string; falsifier?: string; holdings: { assetId: string; weight: number; theme?: string }[]; moves: Record<string, number> },
): Promise<TakeCheck> {
  const lines = input.holdings.map((h) => {
    const name = assetById(h.assetId)?.name ?? h.assetId;
    const mv = input.moves[h.assetId];
    return `- ${name} (${h.weight}%${h.theme ? `, ${h.theme}` : ''})${mv !== undefined ? `: ${mv >= 0 ? '+' : ''}${mv.toFixed(1)}% since the take was made` : ''}`;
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
    return { ...out, signals: out.signals.slice(0, 4), at: new Date().toISOString() };
  }
  throw new Error('check did not finish');
}
