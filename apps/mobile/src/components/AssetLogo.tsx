import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { assetById, type Take } from '@called-it/shared';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { BRAND_PATHS, type BrandKey } from '@/lib/brandPaths';
import { colors, fonts } from '@/lib/theme';
import { Icon, type IconName } from './Icon';

/**
 * How each allowlisted asset is drawn: a real brand mark where Simple Icons
 * has one, a white letter on the brand color where it doesn't, and a Phosphor glyph
 * for things with no logo (gold, currencies, prediction markets).
 */
export type Look =
  | { kind: 'mark'; mark: 'microsoft' | 'coinbase'; bg: string }
  | { kind: 'brand'; brand: BrandKey; bg: string; fg?: string }
  | { kind: 'letters'; text: string; bg: string }
  | { kind: 'icon'; icon: IconName; bg: string };

export const LOOKS: Record<string, Look> = {
  nvda: { kind: 'brand', brand: 'nvidia', bg: '#76B900' },
  msft: { kind: 'mark', mark: 'microsoft', bg: '#FFFFFF' },
  googl: { kind: 'brand', brand: 'google', bg: '#FFFFFF', fg: '#4285F4' },
  tsm: { kind: 'letters', text: 'T', bg: '#C4161C' },
  tsla: { kind: 'brand', brand: 'tesla', bg: '#E82127' },
  aapl: { kind: 'brand', brand: 'apple', bg: '#111111' },
  ccj: { kind: 'letters', text: 'C', bg: '#0072CE' },
  vst: { kind: 'letters', text: 'V', bg: '#00857C' },
  lly: { kind: 'letters', text: 'L', bg: '#D52B1E' },
  nvo: { kind: 'letters', text: 'N', bg: '#001965' },
  spy: { kind: 'icon', icon: 'chart-up', bg: '#1F3A93' },
  coin: { kind: 'mark', mark: 'coinbase', bg: '#0052FF' },
  btc: { kind: 'brand', brand: 'bitcoin', bg: '#FFFFFF', fg: '#F7931A' },
  eth: { kind: 'brand', brand: 'ethereum', bg: '#627EEA' },
  sol: { kind: 'brand', brand: 'solana', bg: '#111111' },
  gold: { kind: 'icon', icon: 'bar', bg: '#C9971A' },
  silver: { kind: 'icon', icon: 'bar', bg: '#8E9196' },
  oil: { kind: 'icon', icon: 'drop', bg: '#2B2B2E' },
  copper: { kind: 'icon', icon: 'cube', bg: '#B5651D' },
  eur: { kind: 'icon', icon: 'eur', bg: '#003399' },
  jpy: { kind: 'icon', icon: 'jpy', bg: '#BC002D' },
  usd: { kind: 'icon', icon: 'usd', bg: '#2E7D32' },
  'pm-fed-cut': { kind: 'icon', icon: 'bank-columns', bg: '#3B4A6B' },
  'pm-recession': { kind: 'icon', icon: 'trend-down', bg: '#9A3412' },
  'pm-agi-lab': { kind: 'icon', icon: 'robot', bg: '#5B5BD6' },
  'pm-btc-150k': { kind: 'brand', brand: 'bitcoin', bg: '#FFFFFF', fg: '#F7931A' },
  'pm-ev-share': { kind: 'icon', icon: 'car', bg: '#0E7490' },
};

/**
 * Where a real logo image comes from when there's no built-in brand mark:
 * the live market data's own logo first, then a public logo by stock ticker.
 * A letter on the brand colour is only the last resort (if the image fails).
 */
function imageFor(id: string): string | undefined {
  const look = LOOKS[id];
  if (look && look.kind !== 'letters') return undefined; // drawn brand mark or glyph wins
  const a = assetById(id);
  if (a?.logo) return a.logo;
  if (a?.class === 'Stock' && /^[A-Z.]{1,6}$/.test(a.symbol)) return `https://financialmodelingprep.com/image-stock/${a.symbol}.png`;
  return undefined;
}

/** Hairline edge on light marks so a white logo doesn't melt into a white card. */
const OUTLINE = 'rgba(0,0,0,0.1)';

/**
 * A ring separates overlapping logos. It's drawn as a band *around* the mark (same
 * outer size), so a light logo keeps its hairline outline even on a matching ring.
 */
export function AssetLogo({ id, size = 32, ring }: { id: string; size?: number; ring?: string }) {
  if (!ring) return <Mark id={id} size={size} />;
  const band = size < 24 ? 1.5 : 2;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: ring, padding: band }}>
      <Mark id={id} size={size - band * 2} />
    </View>
  );
}

function Mark({ id, size }: { id: string; size: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = imageFor(id);
  const logo = src && failed !== src ? src : undefined;
  if (logo) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', borderWidth: 1, borderColor: OUTLINE, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
        <Image source={{ uri: logo }} onError={() => setFailed(logo)} resizeMode="contain" style={{ width: '72%', height: '72%' }} accessible={false} accessibilityIgnoresInvertColors />
      </View>
    );
  }
  const look = LOOKS[id] ?? (id.startsWith('jp-') ? ({ kind: 'icon', icon: 'percent', bg: '#3B4A6B' } as Look) : ({ kind: 'letters', text: id.slice(0, 1).toUpperCase(), bg: colors.ink } as Look));
  const light = look.bg === '#FFFFFF';
  const box = {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: look.bg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderWidth: light ? 1 : 0,
    borderColor: OUTLINE,
    overflow: 'hidden' as const,
  };
  if (look.kind === 'mark') {
    const g = size * (look.mark === 'microsoft' ? 0.5 : 1);
    return (
      <View style={box}>
        {look.mark === 'microsoft' ? (
          <Svg width={g} height={g} viewBox="0 0 22 22">
            <Rect x="0" y="0" width="10" height="10" fill="#F25022" />
            <Rect x="12" y="0" width="10" height="10" fill="#7FBA00" />
            <Rect x="0" y="12" width="10" height="10" fill="#00A4EF" />
            <Rect x="12" y="12" width="10" height="10" fill="#FFB900" />
          </Svg>
        ) : (
          <Svg width={g} height={g} viewBox="0 0 24 24">
            <Circle cx="12" cy="12" r="12" fill="#0052FF" />
            {/* White ring with a squared notch on the right: Coinbase's "C". */}
            <Path fill="#FFFFFF" fillRule="evenodd" d="M12 4.6a7.4 7.4 0 1 0 7.3 8.6h-4.4a3.2 3.2 0 1 1 0-2.4h4.4A7.4 7.4 0 0 0 12 4.6z" />
          </Svg>
        )}
      </View>
    );
  }
  if (look.kind === 'brand') {
    // A full-bleed mark (Bitcoin's coin) fills the circle; the rest sit inset.
    const full = look.brand === 'bitcoin';
    const g = full ? size : size * 0.56;
    return (
      <View style={box}>
        <Svg width={g} height={g} viewBox="0 0 24 24"><Path d={BRAND_PATHS[look.brand]} fill={look.fg ?? colors.white} /></Svg>
      </View>
    );
  }
  if (look.kind === 'icon') {
    return <View style={box}><Icon name={look.icon} size={size * 0.5} color={colors.white} /></View>;
  }
  return (
    <View style={box}>
      <Text style={{ color: colors.white, fontFamily: fonts.heading, fontSize: Math.round(size * 0.46), lineHeight: Math.round(size * 0.56), includeFontPadding: false }} numberOfLines={1}>{look.text}</Text>
    </View>
  );
}

/**
 * A call's picture: its two biggest holdings, overlapping. A call is a basket, so one
 * logo would misread as "this call is about that company" (an Anthropic call showing
 * only Amazon, its biggest holding). Cash never counts.
 */
export function CallLogo({ take, size = 40 }: { take: Take; size?: number }) {
  const ids = [...take.portfolio.holdings]
    .filter((h) => h.assetId !== 'usd')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2)
    .map((h) => h.assetId);
  // An empty basket still holds its slot, so rows stay aligned.
  if (ids.length === 0) return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.fill }} aria-hidden />;
  if (ids.length === 1) return <View aria-hidden><AssetLogo id={ids[0]} size={size} /></View>;
  const s = Math.round(size * 0.68);
  return (
    <View style={{ width: size, height: size }} aria-hidden>
      <View style={{ position: 'absolute', left: 0, top: 0 }}><AssetLogo id={ids[0]} size={s} /></View>
      <View style={{ position: 'absolute', right: 0, bottom: 0 }}><AssetLogo id={ids[1]} size={s} ring={colors.card} /></View>
    </View>
  );
}

/** Overlapping logos for a basket, biggest holding first. */
export function LogoStack({ ids, size = 24, max = 3, ring = colors.card }: { ids: string[]; size?: number; max?: number; ring?: string }) {
  // Two holdings can wear the same logo (Bitcoin and a Bitcoin market): show it once.
  const seen = new Set<string>();
  const unique = ids.filter((id) => {
    const look = LOOKS[id];
    const key = look?.kind === 'brand' ? `brand:${look.brand}` : id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const shown = unique.slice(0, max);
  const extra = unique.length - shown.length;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {shown.map((id, i) => (
        <View key={id} style={{ marginLeft: i ? -size * 0.3 : 0, zIndex: max - i }}>
          <AssetLogo id={id} size={size} ring={ring} />
        </View>
      ))}
      {extra > 0 && <Text style={{ marginLeft: 4, fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] }}>+{extra}</Text>}
    </View>
  );
}
