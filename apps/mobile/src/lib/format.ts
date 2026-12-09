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
