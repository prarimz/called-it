import type { Take } from '@called-it/shared';
import { SLIP_LOOK, slipFacts, type Against, type CardStyle } from '@/components/ShareCard';
import { LOOKS, type Look } from '@/components/AssetLogo';
import { BRAND_PATHS } from './brandPaths';
import { BRAND_MARK_ASPECT, drawBrandMark } from '@/components/Brand';
import { takeTitle } from './themes';
import { auraFor } from './aura';

/**
 * Draws the call slip onto a 1080x1350 canvas (portrait, what X and Instagram
 * show best) and returns a PNG data URL. Mirrors components/ShareCard.tsx.
 */
const W = 1080;
const H = 1350;
const PAD = 84;

/** Serif for the call and figures, as in the app. */
const HEAD = (px: number) => `${px}px Figtree_600SemiBold, Figtree, system-ui, sans-serif`;
/** The Foresia wordmark keeps the logo's face. */
const BRAND = (px: number) => `${px}px SpaceGrotesk_700Bold, "Space Grotesk", system-ui, sans-serif`;
type BodyFace = 'Figtree_400Regular' | 'Figtree_500Medium' | 'Figtree_600SemiBold' | 'Figtree_700Bold';
const BODY = (px: number, w: BodyFace = 'Figtree_400Regular') => `${px}px ${w}, Figtree, system-ui, sans-serif`;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = next;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…”`).width > maxW && last.length > 1) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…”`;
  }
  return lines;
}

function logo(ctx: CanvasRenderingContext2D, id: string, cx: number, cy: number, size: number, ring: string) {
  const look: Look = LOOKS[id] ?? { kind: 'letters', text: id.slice(0, 1).toUpperCase(), bg: '#0E0E10' };
  const r = size / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = look.bg;
  ctx.fill();
  if (look.bg === '#FFFFFF') {
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (look.kind === 'mark') {
    ctx.save();
    if (look.mark === 'microsoft') {
      const g = size * 0.5;
      ctx.translate(cx - g / 2, cy - g / 2);
      ctx.scale(g / 22, g / 22);
      [['#F25022', 0, 0], ['#7FBA00', 12, 0], ['#00A4EF', 0, 12], ['#FFB900', 12, 12]].forEach(([c, x, y]) => {
        ctx.fillStyle = c as string;
        ctx.fillRect(x as number, y as number, 10, 10);
      });
    } else {
      ctx.translate(cx - r, cy - r);
      ctx.scale(size / 24, size / 24);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill(new Path2D('M12 4.6a7.4 7.4 0 1 0 7.3 8.6h-4.4a3.2 3.2 0 1 1 0-2.4h4.4A7.4 7.4 0 0 0 12 4.6z'), 'evenodd');
    }
    ctx.restore();
    return;
  }
  if (look.kind === 'brand') {
    const g = look.brand === 'bitcoin' ? size : size * 0.56;
    ctx.save();
    ctx.translate(cx - g / 2, cy - g / 2);
    ctx.scale(g / 24, g / 24);
    ctx.fillStyle = look.fg ?? '#FFFFFF';
    ctx.fill(new Path2D(BRAND_PATHS[look.brand]));
    ctx.restore();
    return;
  }
  const letter = look.kind === 'letters' ? look.text : id.slice(0, 1).toUpperCase();
  ctx.font = HEAD(Math.round(size * 0.46));
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, cx, cy + 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export async function renderCardPng(take: Take, style: CardStyle = 'paper', against?: Against): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  try {
    await document.fonts?.ready;
  } catch {
    // draw with fallbacks
  }
  const l = SLIP_LOOK[style];
  const f = slipFacts(take, against);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const stampColor = l[f.stampTone];
  const resultColor = f.fresh ? l.ink : f.g >= 0 ? l.gain : l.loss;

  ctx.fillStyle = l.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  // Who called it, and when.
  const headY = PAD + 40;
  {
    const cx = PAD + 34;
    const cy = headY - 12;
    const R = 34;
    const au = auraFor(f.handle);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = au.base;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    for (const lt of au.lights) {
      const gx = cx - R + lt.x * 2 * R;
      const gy = cy - R + lt.y * 2 * R;
      const gr = lt.r * 2 * R;
      const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      grad.addColorStop(0, lt.color);
      grad.addColorStop(1, `${lt.color}00`);
      ctx.fillStyle = grad;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    ctx.restore();
  }
  ctx.font = BODY(38, 'Figtree_600SemiBold');
  ctx.fillStyle = l.ink;
  const handle = `@${f.handle}`;
  ctx.fillText(handle, PAD + 90, headY);
  ctx.font = BODY(38, 'Figtree_500Medium');
  ctx.fillStyle = l.sub;
  ctx.fillText(` · ${f.called}`, PAD + 90 + ctx.measureText(handle).width + 2, headY);

  // The stamp, once the call settles.
  if (f.stamp) {
  ctx.save();
  ctx.font = HEAD(34);
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '4px';
  const sw = ctx.measureText(f.stamp).width + 40;
  ctx.translate(W - PAD - sw / 2, headY - 12);
  ctx.rotate((-6 * Math.PI) / 180);
  ctx.strokeStyle = stampColor;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(-sw / 2, -32, sw, 64, 14);
  ctx.stroke();
  ctx.fillStyle = stampColor;
  ctx.textAlign = 'center';
  ctx.fillText(f.stamp, 0, 12);
  ctx.restore();
  }

  // The call, in their words.
  let y = PAD + 190;
  if (f.against) {
    ctx.font = BODY(38, 'Figtree_600SemiBold');
    ctx.fillStyle = l.loss;
    ctx.fillText(f.against, PAD, y - 20);
    y += 60;
  }
  ctx.font = HEAD(74);
  ctx.fillStyle = f.against ? l.sub : l.ink;
  for (const ln of wrap(ctx, `“${take.text}”`, W - PAD * 2, 5)) {
    ctx.fillText(ln, PAD, y);
    y += 86;
  }

  // Bottom block, anchored to the foot.
  const stubY = H - PAD;
  const resultY = stubY - 120;
  const tearY = resultY - 190;

  // The line since it was called.
  const chartTop = y + 10;
  const chartBottom = tearY - 60;
  const data = take.history.length > 1 ? take.history : [take.investedUsd, take.investedUsd];
  if (!f.fresh && chartBottom - chartTop > 80) {
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    const px = (i: number) => PAD + (i / (data.length - 1)) * (W - PAD * 2);
    const py = (v: number) => chartTop + (1 - (v - min) / span) * (chartBottom - chartTop);
    ctx.setLineDash([6, 14]);
    ctx.strokeStyle = l.rule;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(PAD, py(data[0]));
    ctx.lineTo(W - PAD, py(data[0]));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = resultColor === l.ink ? l.sub : resultColor;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    data.forEach((v, i) => (i ? ctx.lineTo(px(i), py(v)) : ctx.moveTo(px(i), py(v))));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px(data.length - 1), py(data[data.length - 1]), 13, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
  }

  // The tear.
  ctx.setLineDash([14, 12]);
  ctx.strokeStyle = l.rule;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, tearY);
  ctx.lineTo(W, tearY);
  ctx.stroke();
  ctx.setLineDash([]);

  // What it holds, and how it's doing.
  const size = 72;
  f.holdings.slice(0, 4).forEach((id, i) => logo(ctx, id, PAD + size / 2 + i * size * 0.72, resultY - 92, size, l.bg));
  ctx.font = BODY(36, 'Figtree_500Medium');
  ctx.fillStyle = l.sub;
  ctx.fillText(f.ends, PAD, resultY + 4);

  ctx.font = BODY(112, 'Figtree_700Bold');
  ctx.fillStyle = resultColor;
  ctx.textAlign = 'right';
  ctx.fillText(f.result, W - PAD, resultY - 40);
  ctx.font = BODY(36, 'Figtree_500Medium');
  ctx.fillStyle = l.sub;
  ctx.fillText(f.resultNote, W - PAD, resultY + 4);
  ctx.textAlign = 'left';

  // The stub.
  ctx.save();
  ctx.font = BODY(30, 'Figtree_600SemiBold');
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '4px';
  ctx.fillStyle = l.sub;
  ctx.fillText(`SLIP No. ${f.slipNo}`, PAD, stubY);
  ctx.restore();
  ctx.font = BRAND(44);
  const bw = ctx.measureText('Foresia').width;
  const markH = 46;
  const markW = markH * BRAND_MARK_ASPECT;
  const gap = 18;
  drawBrandMark(ctx, W - PAD - bw - gap - markW, stubY - 15, markH, l.mark);
  ctx.fillStyle = l.ink;
  ctx.fillText('Foresia', W - PAD - bw, stubY);

  return canvas.toDataURL('image/png');
}

/** Download the card as a PNG (web). */
export async function saveCardImage(take: Take, style: CardStyle, against?: Against): Promise<boolean> {
  const url = await renderCardPng(take, style, against);
  if (!url) return false;
  const a = document.createElement('a');
  a.href = url;
  a.download = `${takeTitle(take).replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'foresia-call'}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
