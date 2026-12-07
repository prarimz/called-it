import { serve } from '@hono/node-server';
import { app } from './api.js';

const port = Number(process.env.PORT ?? 3001);
serve({ fetch: app.fetch, port }, () => {
  console.log(`API on http://localhost:${port}/api (AI ${process.env.ANTHROPIC_API_KEY ? 'on' : 'OFF: set ANTHROPIC_API_KEY in apps/api/.env'})`);
});
