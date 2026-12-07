import { serve } from '@hono/node-server';
import { site } from './site.js';

const port = Number(process.env.PORT ?? 3001);
serve({ fetch: site.fetch, port }, () => {
  console.log(`API on http://localhost:${port}/api (AI ${process.env.ANTHROPIC_API_KEY ? 'on' : 'OFF: set ANTHROPIC_API_KEY in apps/api/.env'})`);
});
