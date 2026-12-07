// Cloudflare Worker entry. /api/* and /t/* run here (see site.ts); every
// other path is served from ./public (the Expo web build) by Workers static
// assets, with unknown paths falling back to index.html (see wrangler.jsonc).
import { site } from './site.js';

export default site;
