import type { Take } from '@called-it/shared';
import type { CardStyle } from '@/components/ShareCard';
import { groupThemes, takeTitle, THEME_SHADES } from './themes';
import { gainPct } from './format';

/**
 * Draws the share card onto a 1080x1350 canvas (portrait, what X and
 * Instagram show best) and returns a PNG data URL. Mirrors ShareCard.tsx.
 */
const W = 1080;
const H = 1350;
const PAD = 84;

const LOOK: Record<CardStyle, { bg: string; ink: string; sub: string; accent: string; gain: string; rule: string; box: string; dark: boolean }> = {
  paper: { bg: '#F1EFE8', ink: '#0E0E10', sub: '#5E5E62', accent: '#2D4BE0', gain: '#0F7B3F', rule: '#D6D4CB', box: '#B9B9B0', dark: false },
  navy: { bg: '#0F1E4D', ink: '#FFFFFF', sub: 'rgba(255,255,255,0.7)', accent: '#A9BBFF', gain: '#7DE0A6', rule: 'rgba(255,255,255,0.18)', box: 'rgba(255,255,255,0.45)', dark: true },
  ink: { bg: '#0E0E10', ink: '#FFFFFF', sub: 'rgba(255,255,255,0.65)', accent: '#8EA3F6', gain: '#5CD08B', rule: 'rgba(255,255,255,0.15)', box: 'rgba(255,255,255,0.45)', dark: true },
};
const DARK_SHADES = ['#E3E9FF', '#B9C6FB', '#8EA3F6', '#6680EF', '#4361E6', '#2D4BE0'];

const HEAD = (px: number) => `${px}px SpaceGrotesk_700Bold, "Space Grotesk", system-ui, sans-serif`;
const BODY = (px: number, w: 'Inter_400Regular' | 'Inter_500Medium' | 'Inter_600SemiBold' | 'Inter_700Bold' = 'Inter_400Regular') => `${px}px ${w}, Inter, system-ui, sans-serif`;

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
    while (ctx.measureText(`${last}…`).width > maxW && last.length > 1) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function renderCardPng(take: Take, style: CardStyle = 'paper'): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  try {
    await document.fonts?.ready;
  } catch {
    // draw with fallbacks
  }
  const l = LOOK[style];
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = l.bg;
  ctx.fillRect(0, 0, W, H);

  // Brand, top right.
  ctx.textBaseline = 'alphabetic';
  ctx.font = HEAD(40);
  const brand = 'called it';
  const bw = ctx.measureText(brand).width;
  const dot = ctx.measureText('.').width;
  ctx.fillStyle = l.ink;
  ctx.fillText(brand, W - PAD - bw - dot, PAD + 30);
  ctx.fillStyle = l.accent;
  ctx.fillText('.', W - PAD - dot, PAD + 30);

  // Title.
  let y = PAD + 150;
  ctx.font = HEAD(92);
  ctx.fillStyle = l.ink;
  for (const ln of wrap(ctx, takeTitle(take), W - PAD * 2, 3)) {
    ctx.fillText(ln, PAD, y);
    y += 100;
  }

  // Their words.
  y += 4;
  ctx.font = BODY(38);
  ctx.fillStyle = l.sub;
  for (const ln of wrap(ctx, take.text, W - PAD * 2, 3)) {
    ctx.fillText(ln, PAD, y);
    y += 52;
  }

  // Theme bar.
  y += 30;
  const groups = groupThemes(take.portfolio.holdings);
  const ramp = l.dark ? DARK_SHADES : THEME_SHADES;
  const gap = 10;
  const barW = W - PAD * 2 - gap * (groups.length - 1);
  const total = groups.reduce((s, g) => s + g.weight, 0) || 100;
  let x = PAD;
  let shade = 0;
  for (const g of groups) {
    const w = (g.weight / total) * barW;
    roundRect(ctx, x, y, w, 46, 8);
    if (g.cash) {
      ctx.strokeStyle = l.box;
      ctx.lineWidth = 4;
      ctx.stroke();
    } else {
      ctx.fillStyle = ramp[Math.min(shade++, ramp.length - 1)];
      ctx.fill();
    }
    x += w + gap;
  }

  // Legend.
  y += 104;
  shade = 0;
  for (const g of groups.slice(0, 6)) {
    roundRect(ctx, PAD, y - 30, 32, 32, 4);
    if (g.cash) {
      ctx.strokeStyle = l.box;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      ctx.fillStyle = ramp[Math.min(shade++, ramp.length - 1)];
      ctx.fill();
    }
    ctx.font = BODY(40, 'Inter_500Medium');
    ctx.fillStyle = g.cash ? l.sub : l.ink;
    ctx.fillText(wrap(ctx, g.name, W - PAD * 2 - 200, 1)[0] ?? g.name, PAD + 56, y);
    ctx.font = BODY(40, 'Inter_600SemiBold');
    const pct = `${g.weight}%`;
    ctx.fillText(pct, W - PAD - ctx.measureText(pct).width, y);
    y += 62;
  }

  // Result.
  const g = gainPct(take.investedUsd, take.valueUsd);
  const fresh = Math.abs(g) < 0.5;
  const footY = H - PAD - 10;
  const resY = footY - 120;
  if (fresh) {
    ctx.font = BODY(80, 'Inter_700Bold');
    ctx.fillStyle = l.ink;
    ctx.fillText(`Believer No. ${take.copies + 1}`, PAD, resY);
  } else {
    ctx.font = BODY(96, 'Inter_700Bold');
    ctx.fillStyle = g >= 0 ? l.gain : '#E0675C';
    const s = `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}%`;
    ctx.fillText(s, PAD, resY);
    const sw = ctx.measureText(s).width;
    ctx.font = BODY(40);
    ctx.fillStyle = l.sub;
    ctx.fillText(`since ${new Date(take.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`, PAD + sw + 24, resY);
  }

  // Footer rule and call to action.
  ctx.fillStyle = l.rule;
  ctx.fillRect(PAD, footY - 66, W - PAD * 2, 3);
  ctx.font = HEAD(46);
  ctx.fillStyle = l.accent;
  ctx.fillText('Back it or make your own', PAD, footY);
  const arrow = '→';
  ctx.fillText(arrow, W - PAD - ctx.measureText(arrow).width, footY);

  return canvas.toDataURL('image/png');
}

/** Download the card as a PNG (web). */
export async function saveCardImage(take: Take, style: CardStyle): Promise<boolean> {
  const url = await renderCardPng(take, style);
  if (!url) return false;
  const a = document.createElement('a');
  a.href = url;
  a.download = `${takeTitle(take).replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'called-it'}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
