export function usd(n: number, opts: { cents?: boolean } = {}): string {
  const cents = opts.cents ?? n < 1000;
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
}

export function pct(n: number, signed = true): string {
  const s = `${Math.abs(n).toFixed(1)}%`;
  if (!signed) return s;
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}

export function gainPct(invested: number, value: number): number {
  return invested === 0 ? 0 : ((value - invested) / invested) * 100;
}

const HORIZON_MONTHS = { '3mo': 3, '6mo': 6, '1yr': 12, '2yr': 24 } as const;

const COUNT: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, eighteen: 18, 'twenty-four': 24, thirty: 30 };

/**
 * When a call says it ends ("within eighteen months", "in 2 years", "by the end of 2027",
 * "next year"): that date, or null when it names no period (or one too short or long for a call).
 */
export function statedEnd(text: string, now = new Date()): Date | null {
  const t = text.toLowerCase().replace(/twenty four/g, 'twenty-four');
  const d = new Date(now);
  const n = t.match(/\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|eighteen|twenty-four|thirty)\s+(week|month|year)s?\b/);
  const y = t.match(/\b(?:by|before|in|end of|until)\s+(?:the\s+end\s+of\s+)?(20\d\d)\b/);
  if (n) {
    const k = /^\d+$/.test(n[1]) ? Number(n[1]) : COUNT[n[1]];
    if (n[2] === 'week') d.setDate(d.getDate() + 7 * k);
    else d.setMonth(d.getMonth() + (n[2] === 'year' ? 12 * k : k));
  } else if (y) d.setFullYear(Number(y[1]), 11, 31);
  else if (/\bnext year\b/.test(t)) d.setFullYear(now.getFullYear() + 1, 11, 31);
  else if (/\bthis year\b/.test(t)) d.setFullYear(now.getFullYear(), 11, 31);
  else return null;
  const months = (d.getTime() - now.getTime()) / (30.44 * 86_400_000);
  return months >= 1.5 && months <= 36 ? d : null;
}

/** The end option closest to a stated end ("eighteen months" → 2Y). */
export function nearestHorizon(end: Date, now = new Date()): keyof typeof HORIZON_MONTHS {
  const months = (end.getTime() - now.getTime()) / (30.44 * 86_400_000);
  return (Object.keys(HORIZON_MONTHS) as (keyof typeof HORIZON_MONTHS)[]).reduce((a, b) => (Math.abs(HORIZON_MONTHS[b] - months) < Math.abs(HORIZON_MONTHS[a] - months) ? b : a));
}

/** A call's period in words, for "over the next …": "6 months", "year", "18 months", "2 years". */
export function periodWords(months: number): string {
  const m = Math.round(months);
  return m === 12 ? 'year' : m % 12 === 0 ? `${m / 12} years` : `${m} months`;
}

export function resolveDate(from: Date, horizon: keyof typeof HORIZON_MONTHS): Date {
  const d = new Date(from);
  d.setMonth(d.getMonth() + HORIZON_MONTHS[horizon]);
  return d;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function horizonLabel(h: string): string {
  return { '3mo': '3 months', '6mo': '6 months', '1yr': '1 year', '2yr': '2 years' }[h] ?? h;
}

/** 842 → "842", 1284 → "1.3k", 12400 → "12k". */
export function compact(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return `${k < 10 ? k.toFixed(1).replace(/\.0$/, '') : Math.round(k)}k`;
}

/** Money you can put in: whole dollars, always rounded down (you can't invest cents you don't have). */
export const available = (n: number) => usd(wholeDollars(n), { cents: false });

/** Whole dollars you can put in: cents first (so $956.9999 is $957), then rounded down. */
export const wholeDollars = (n: number) => Math.max(0, Math.floor(Math.round(n * 100) / 100));

/** "+$12.40", "−$3.10", and a plain "$0.00" when it rounds to nothing. */
export function signedUsd(n: number, cents = true): string {
  const r = cents ? Math.round(n * 100) / 100 : Math.round(n);
  return r === 0 ? usd(0, { cents }) : `${r > 0 ? '+' : '−'}${usd(Math.abs(n), { cents })}`;
}

/** An average for a record strip: "+17.0%", or "—" when there's nothing settled. */
export const recordPct = (n: number | null) => (n === null ? '—' : `${n >= 0.05 ? '+' : n <= -0.05 ? '−' : ''}${Math.abs(n).toFixed(1)}%`);

/** A lead over the S&P in points: "+11.0 pts", or "—". */
export const recordPts = (n: number | null) => (n === null ? '—' : `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)} pts`);

/** How long something ran, in the unit people say it: "3 weeks", "6 months", "2 years" (short: "3 wk", "6 mo", "2 yr"). */
/** Watched for under a day: nothing to compare yet ("added today"); after that, the move since. */
export const addedToday = (at: string | undefined) => !!at && Date.now() - Date.parse(at) < 86_400_000;

export function runLength(fromIso: string, toIso: string, short = false): string {
  const days = Math.max(1, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000));
  const unit = (n: number, w: string, abbr: string) => (short ? `${n} ${abbr}` : `${n} ${w}${n === 1 ? '' : 's'}`);
  if (days < 14) return unit(days, 'day', 'd');
  if (days < 60) return unit(Math.round(days / 7), 'week', 'wk');
  const months = Math.round(days / 30.44);
  // Whole years read as years ("1 year", "2 years"); anything else in months ("18 months").
  return months >= 12 && months % 12 === 0 ? unit(months / 12, 'year', 'yr') : unit(months, 'month', 'mo');
}

/** An asset price at its own precision: "$78.20", "$104,210", "$0.00680". */
export const priceText = (p: number) => (p >= 1000 ? `$${p.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : p >= 1 ? `$${p.toFixed(2)}` : `$${p.toPrecision(3)}`);
