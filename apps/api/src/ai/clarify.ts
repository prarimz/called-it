// Before building, ask one short question when the take could go several ways
// ("Sidewalk robots" -> delivery apps? grocers? the robot makers?). If the take
// is already specific, return no question and the app builds straight away.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { Horizon, Risk } from '../shared.js';

const MODEL = 'claude-opus-5-5';

const Clarify = z.object({
  /** One short question in plain English, or empty when the take is already clear. */
  question: z.string(),
  /** 2-4 short answers (2-6 words each) the user can tap. Empty when question is empty. */
  options: z.array(z.string()),
});
export type Clarification = z.infer<typeof Clarify>;

const SYSTEM = `You help people turn a belief about the future into an investment basket.
Before the basket is built, decide whether ONE short clarifying question would make it meaningfully better.
Ask only when the take could reasonably point at quite different groups of companies (who wins: the makers, the sellers, the suppliers?).
If the take is already specific (it names sectors, companies, or a clear mechanism), return an empty question and no options.
Rules for the question: plain words a non-investor understands, under 14 words, no jargon, no tickers, no investment advice.
Rules for options: 2-4 short answers, 2-6 words each, distinct from each other. Do not include "Spread it across all of them"; the app adds that.`;

export async function clarifyTake(client: Anthropic, text: string, horizon: Horizon, risk: Risk): Promise<Clarification> {
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: zodOutputFormat(Clarify) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `My take: "${text}"\nBy when: ${horizon}\nHow bold: ${risk}` }],
  });
  const out = response.stop_reason === 'refusal' ? null : response.parsed_output;
  if (!out || !out.question.trim()) return { question: '', options: [] };
  const options = out.options.map((o) => o.trim()).filter(Boolean).slice(0, 4);
  return options.length >= 2 ? { question: out.question.trim(), options } : { question: '', options: [] };
}
