import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { ASSETS, type Asset, type Take } from '@called-it/shared';
import { AssetLogo, CallLogo } from './AssetLogo';
import { LineChart } from './LineChart';
import { glassStyle } from './Glass';
import { takeTitle } from '@/lib/themes';
import { compact, gainPct } from '@/lib/format';
import { colors, fonts, space } from '@/lib/theme';

/**
 * Explore, laid out like a markets page rather than a stack of identical cards:
 * one editorial lead call, then a dense ticker list, movers as a strip, and a quiet
 * settled list. Actions live on the call itself; rows just open it.
 */

// numberOfLines={1} doesn't stop wrapping on this RN Web version; force one line there.
const oneLine: TextStyle = Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as TextStyle) : {};

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;
const tone = (n: number) => (n >= 0 ? colors.gain : colors.loss);

/** Dense ticker rows: rank, logo, call, sparkline, return. Tap to open. */
export function CallTicker({ takes, onOpen, startRank = 2 }: { takes: Take[]; onOpen: (t: Take) => void; startRank?: number }) {
  return (
    <View>
      {takes.map((t, i) => {
        const g = gainPct(t.investedUsd, t.valueUsd);
        return (
          <Pressable
            key={t.id}
            onPress={() => onOpen(t)}
            accessibilityRole="button"
            accessibilityLabel={`${takeTitle(t)} by @${t.authorHandle}, ${g >= 0 ? 'up' : 'down'} ${Math.abs(g).toFixed(1)}% since called`}
            style={({ pressed }) => [s.tick, i > 0 && s.tickLine, pressed && { opacity: 0.6 }]}
          >
            <Text style={s.rank}>{startRank + i}</Text>
            <CallLogo take={t} size={30} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[s.tickTitle, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
              <Text style={[s.small, oneLine]} numberOfLines={1}>@{t.authorHandle} · {compact(t.copies)} backing</Text>
            </View>
            <View style={{ width: 54 }}>
              <LineChart data={t.history} height={24} fill={false} color={tone(g)} />
            </View>
            <Text style={[s.tickReturn, { color: tone(g) }]}>{signed(g)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const MOVER_FALLBACK = ['sol', 'coin', 'ccj', 'tsla', 'nvda', 'btc', 'gold', 'oil'];

/** Today's movers as a strip of small glass chips. Tap one to start a call on it. */
export function MoverStrip({ assets, onPick }: { assets?: Asset[] | null; onPick: (a: Asset) => void }) {
  const live = assets?.filter((a) => a.class !== 'Prediction' && Number.isFinite(a.change24h));
  const pool = live?.length ? live : MOVER_FALLBACK.map((id) => ASSETS.find((a) => a.id === id)).filter((a): a is Asset => !!a);
  const movers = [...pool].sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h)).slice(0, 8);
  // Vertical padding (offset by negative margin) so the chips' glass shadows aren't clipped by the scroller.
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginVertical: -14 }} contentContainerStyle={{ paddingHorizontal: space.xl, paddingVertical: 14, gap: space.sm }}>
      {movers.map((a) => (
        <Pressable
          key={a.id}
          onPress={() => onPick(a)}
          accessibilityRole="button"
          accessibilityLabel={`${a.name}, ${a.change24h >= 0 ? 'up' : 'down'} ${Math.abs(a.change24h).toFixed(1)}% today. Make a call`}
          style={({ pressed }) => [s.mover, pressed && { transform: [{ scale: 0.96 }] }]}
        >
          <AssetLogo id={a.id} size={22} />
          <Text style={s.moverSym}>{a.symbol}</Text>
          <Text style={[s.moverPct, { color: tone(a.change24h) }]}>{signed(a.change24h)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Settled calls: a mark, the call, the result. No pills. */
export function SettledList({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  return (
    <View>
      {takes.map((t, i) => {
        const called = t.status === 'called';
        const g = gainPct(t.investedUsd, t.valueUsd);
        return (
          <Pressable key={t.id} onPress={() => onOpen(t)} accessibilityRole="button" accessibilityLabel={`${takeTitle(t)}, ${called ? 'called it' : 'missed'}, ${signed(g)}`} style={({ pressed }) => [s.tick, i > 0 && s.tickLine, pressed && { opacity: 0.6 }]}>
            <Text style={[s.mark, { color: called ? colors.gain : colors.loss }]}>{called ? '✓' : '✗'}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[s.tickTitle, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
              <Text style={[s.small, oneLine]} numberOfLines={1}>@{t.authorHandle} · {called ? 'called it' : 'missed'}</Text>
            </View>
            <Text style={[s.tickReturn, { color: tone(g) }]}>{signed(g)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  kicker: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  leadTitle: { fontFamily: fonts.headingSemi, fontSize: 28, lineHeight: 33, letterSpacing: -0.6, color: colors.ink },
  byline: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  bylineName: { fontFamily: fonts.bodySemi, color: colors.ink },
  leadNumbers: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.muted },
  leadReturn: { fontFamily: fonts.headingSemi, fontSize: 20, fontVariant: ['tabular-nums'] },
  quote: { borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: space.md, gap: 2 },
  quoteHead: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accent },
  quoteText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  tick: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  hotPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  hotPct: { fontFamily: fonts.bodySemi, fontSize: 13, fontVariant: ['tabular-nums'] },
  tickLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rank: { width: 16, fontFamily: fonts.bodySemi, fontSize: 13, color: colors.faint, textAlign: 'center', fontVariant: ['tabular-nums'] },
  tickTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  tickReturn: { minWidth: 58, textAlign: 'right', fontFamily: fonts.bodySemi, fontSize: 15, fontVariant: ['tabular-nums'] },
  mover: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingLeft: 7, paddingRight: 12, borderRadius: 18, ...glassStyle('thin') },
  moverSym: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  moverPct: { fontFamily: fonts.bodySemi, fontSize: 13, fontVariant: ['tabular-nums'] },
  mark: { width: 16, textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 15 },
});

const DAY = 24 * 60 * 60 * 1000;

/** How much a call moved since its previous price point (about a day in the mock data). */
export function todayMove(t: Take): number {
  const h = t.history;
  if (h.length < 2 || h[h.length - 2] <= 0) return 0;
  return ((h[h.length - 1] - h[h.length - 2]) / h[h.length - 2]) * 100;
}

type Hot = { take: Take; why: string; move: number; score: number };

/**
 * What's happening right now across calls: the fastest movers today and calls whose
 * maker just posted an update. One reason per row, so it reads like a feed, not a table.
 */
export function HotNow({ takes, onOpen, now = Date.now() }: { takes: Take[]; onOpen: (t: Take) => void; now?: number }) {
  const hot: Hot[] = takes
    .map((t) => {
      const move = todayMove(t);
      const last = t.updates?.[t.updates.length - 1];
      const fresh = last && now - new Date(last.at).getTime() < DAY;
      const why = fresh ? `New update: ${last.text}` : `${signed(move)} today`;
      return { take: t, why, move, score: Math.abs(move) + (fresh ? 3 : 0) };
    })
    .filter((h) => h.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  if (!hot.length) return null;
  return (
    <View>
      {hot.map(({ take: t, why, move }, i) => (
        <Pressable
          key={t.id}
          onPress={() => onOpen(t)}
          accessibilityRole="button"
          accessibilityLabel={`${takeTitle(t)}. ${why}`}
          style={({ pressed }) => [s.tick, i > 0 && s.tickLine, pressed && { opacity: 0.6 }]}
        >
          <CallLogo take={t} size={30} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.tickTitle, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
            <Text style={[s.small, oneLine]} numberOfLines={1}>{why}</Text>
          </View>
          <View style={[s.hotPill, { backgroundColor: move >= 0 ? colors.gainSoft : colors.lossSoft }]}>
            <Text style={[s.hotPct, { color: tone(move) }]}>{signed(move)}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

