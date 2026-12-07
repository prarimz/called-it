// The Worker's front door: the JSON API under /api, plus /t/:id share links.
// A share link returns a tiny HTML page with Open Graph / Twitter card tags
// (title, summary, the take's card image) so X and iMessage show a preview,
// then sends people on to the app's take page.
import { Hono } from 'hono';
import { app as api } from './api.js';
import { mcp } from './mcp.js';
import type { Env } from './limits.js';
import { getTake, kv } from './store.js';

export const site = new Hono<{ Bindings: Env }>();
site.route('/', api);
// MCP server for Claude, ChatGPT and other assistants (see mcp.ts).
site.route('/mcp', mcp);

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

site.get('/t/:id', async (c) => {
  const id = c.req.param('id');
  const t = await getTake(kv(c.env), id);
  const origin = new URL(c.req.url).origin;
  const appUrl = `${origin}/take/${encodeURIComponent(id)}`;
  if (!t) return c.redirect(origin, 302);

  const p = t.portfolio as { title?: string };
  const title = p.title?.trim() || t.text.slice(0, 60);
  const gain = t.investedUsd > 0 ? ((t.valueUsd - t.investedUsd) / t.investedUsd) * 100 : 0;
  const desc = `${t.text} · ${gain >= 0 ? '+' : '−'}${Math.abs(gain).toFixed(1)}% · ${t.copies.toLocaleString('en-US')} backing · by @${t.authorHandle} on Foresia`;
  const image = t.hasImage ? `${origin}/api/takes/${encodeURIComponent(id)}/image.png` : '';

  return c.html(`<!doctype html><html><head><meta charset="utf-8">
<title>${esc(title)} · Foresia</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Foresia">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(`${origin}/t/${id}`)}">
${image ? `<meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="1080"><meta property="og:image:height" content="1350">` : ''}
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
${image ? `<meta name="twitter:image" content="${esc(image)}">` : ''}
<meta http-equiv="refresh" content="0; url=${esc(appUrl)}">
</head><body><a href="${esc(appUrl)}">Open ${esc(title)} on Foresia</a></body></html>`);
});
