// Cloudflare Worker entry. /api/*, /t/* and /mcp run here (see site.ts); every
// other path is served from ./public (the Expo web build) by Workers static
// assets, with unknown paths falling back to index.html (see wrangler.jsonc).
// The cron trigger runs the agent over every call that has it on (agentRuns.ts).
import { site } from './site.js';
import { runAgents } from './agentRuns.js';
import type { Env } from './limits.js';

export default {
  fetch: site.fetch,
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(runAgents(env).then((r) => console.log(`agent run: ${r.ran} calls`)));
  },
};
