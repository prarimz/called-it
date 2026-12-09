import { StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { LineChart } from './LineChart';
import { LogoStack } from './AssetLogo';
import { Wordmark } from './Brand';
import { Avatar } from './ui';
import { gainPct } from '@/lib/format';
import { verdictOf } from '@/lib/perf';
import { fonts, oneLine } from '@/lib/theme';

export const CARD_STYLES = ['paper', 'navy', 'ink'] as const;
export type CardStyle = (typeof CARD_STYLES)[number];

export interface SlipLook {
  bg: string;
  ink: string;
  sub: string;
  rule: string;
  gain: string;
  loss: string;
  accent: string;
  avatar: string;
  /** Foresia mark colour on this background. */
  mark: string;
  border?: string;
}

/** Shared with the canvas renderer (lib/cardImage.web.ts) so both match. */
export const SLIP_LOOK: Record<CardStyle, SlipLook> = {
  paper: { bg: '#FFFFFF', ink: '#0E0E10', sub: '#6B6B70', rule: '#D9D7CE', gain: '#0F7B3F', loss: '#B3261E', accent: '#0B7366', avatar: '#0B7366', mark: '#0C7A6C', border: '#E6E4DC' },
  // Brand teal (was navy blue before the Foresia rebrand; key kept so saved choices still work).
  navy: { bg: '#083C38', ink: '#FFFFFF', sub: 'rgba(255,255,255,0.66)', rule: 'rgba(255,255,255,0.22)', gain: '#7DE0A6', loss: '#FF8A7A', accent: '#7FD0C3', avatar: '#0B7366', mark: '#FFFFFF' },
  ink: { bg: '#0E0E10', ink: '#FFFFFF', sub: 'rgba(255,255,255,0.62)', rule: 'rgba(255,255,255,0.2)', gain: '#5CD08B', loss: '#FF8A7A', accent: '#7FD0C3', avatar: '#0B7366', mark: '#1AAA96' },
};

/** For a doubt slip: who is doubting (you) and whose call it's against. */
export interface Against {
  by: string;
  maker: string;
}

/** What the slip says, worked out once for the card and the image. */
export function slipFacts(take: Take, against?: Against) {
  const g = gainPct(take.investedUsd, take.valueUsd);
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  // A stamp only once the call settles.
  const verdict = verdictOf(take);
  const stamp = verdict === null ? null : verdict ? 'CALLED IT ✓' : 'MISSED';
  const stampTone: 'gain' | 'loss' = verdict ? 'gain' : 'loss';
  const fresh = take.status === 'live' && Math.abs(g) < 0.5;
  const doubt = take.side === 'short';
  return {
    g,
    fresh,
    // A doubt must never read as an endorsement when shared out of context.
    against: doubt && against ? `@${against.by} doubts @${against.maker}` : null,
    // The slip is signed by whoever is sharing their position: the doubter on a doubt.
    handle: doubt && against ? against.by : take.authorHandle,
    result: fresh ? 'Day 1' : `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}%`,
    resultNote: doubt && take.status === 'live' ? 'doubting' : fresh ? 'just called' : take.status === 'live' ? 'so far' : 'final',
    called: day(take.createdAt),
    ends: take.status === 'live' ? `Ends ${day(take.resolvesAt)}` : `Settled ${day(take.resolvesAt)}`,
    stamp,
    stampTone,
    slipNo: take.id.replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase().padStart(4, '0'),
    holdings: take.portfolio.holdings.filter((h) => h.assetId !== 'usd').map((h) => h.assetId),
  };
}

/**
 * The image people post: a call slip. Who called it and when, the call in
 * their own words, the line since (stamped once it settles), then the tear-off with what it
 * holds and how it's doing. Same receipt as the welcome screen.
 */
export function ShareCard({ take, style = 'paper', against }: { take: Take; style?: CardStyle; against?: Against }) {
  const l = SLIP_LOOK[style];
  const f = slipFacts(take, against);
  const stampColor = l[f.stampTone];
  const resultColor = f.fresh ? l.ink : f.g >= 0 ? l.gain : l.loss;

  return (
    <View
      style={[s.card, { backgroundColor: l.bg, borderColor: l.border ?? l.bg }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${f.against ?? `Call by @${f.handle}`}: ${take.text}. ${f.result} ${f.resultNote}. ${f.ends}.`}
    >
      <View style={s.head}>
        <Avatar name={f.handle} size={24} />
        <Text style={[s.meta, oneLine, { color: l.sub, flex: 1 }]} numberOfLines={1}>
          <Text style={{ color: l.ink, fontFamily: fonts.bodySemi }}>@{f.handle}</Text> · {f.called}
        </Text>
        {f.stamp ? (
          <View style={[s.stamp, { borderColor: stampColor }]}>
            <Text style={[s.stampText, { color: stampColor }]}>{f.stamp}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ gap: 6 }}>
        {f.against ? <Text style={[s.meta, { color: l.loss, fontFamily: fonts.bodySemi }]}>{f.against}</Text> : null}
        <Text style={[s.quote, { color: f.against ? l.sub : l.ink }]} numberOfLines={4}>“{take.text}”</Text>
      </View>

      {/* Nothing to draw on day one: the holdings and end date sit right under the words instead. */}
      {!f.fresh && <LineChart data={take.history.length ? take.history : [take.investedUsd]} height={72} fill={false} baseline color={resultColor === l.ink ? l.sub : resultColor} />}

      <View style={[s.tear, { borderColor: l.rule }]} />

      <View style={s.foot}>
        <View style={{ flex: 1, gap: 6 }}>
          <LogoStack ids={f.holdings} size={24} ring={l.bg} />
          <Text style={[s.meta, s.num, { color: l.sub }]}>{f.ends}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[s.result, oneLine, f.fresh && s.resultFresh, { color: resultColor }]}>{f.result}</Text>
          <Text style={[s.meta, { color: l.sub }]}>{f.resultNote}</Text>
        </View>
      </View>

      <View style={s.stub}>
        <Text style={[s.slip, s.num, { color: l.sub }]}>SLIP No. {f.slipNo}</Text>
        <Wordmark size={15} color={l.ink} markColor={l.mark} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 20, gap: 14, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  num: { fontVariant: ['tabular-nums'] },
  stamp: { borderWidth: 2, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, transform: [{ rotate: '-6deg' }] },
  stampText: { fontFamily: fonts.heading, fontSize: 11, letterSpacing: 1.3, ...oneLine },
  quote: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 29, letterSpacing: -0.6 },
  tear: { borderTopWidth: 1, borderStyle: 'dashed', marginHorizontal: -20 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  result: { fontFamily: fonts.bodySemi, fontSize: 28, lineHeight: 32, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  resultFresh: { fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  stub: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 2 },
  slip: { fontFamily: fonts.bodyMedium, fontSize: 11, letterSpacing: 1, opacity: 0.7 },
});
