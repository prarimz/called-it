// Cloudflare Worker entry. Requests to /api/* run this Hono app; every other
// path is served from ./public (the Expo web build) by Workers static assets,
// with unknown paths falling back to index.html (see wrangler.jsonc).
import { app } from './api.js';

export default app;
