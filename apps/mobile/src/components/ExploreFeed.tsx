import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ASSETS, type Asset, type Take } from '@called-it/shared';
import { AssetLogo, CallLogo } from './AssetLogo';
import { LineChart } from './LineChart';
import { glassStyle } from './Glass';
import { Verdict } from './ui';
import { ListCard } from './ExploreLists';
import { takeTitle } from '@/lib/themes';
import { compact, gainPct } from '@/lib/format';
import { colors, fonts, space, oneLine, row } from '@/lib/theme';

/**
 * Explore, laid out like a markets page rather than a stack of identical cards:
 * one editorial lead call, then a dense ticker list, movers as a strip, and a quiet
 * settled list. Actions live on the call itself; rows just open it.
 */

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;
const tone = (n: number) => (n >= 0 ? colors.gain : colors.loss);

/** Dense ticker rows: rank, logo, call, sparkline, return. Tap to open. */
export function CallTicker({ takes, onOpen, startRank = 2, showRank = true }: { takes: Take[]; onOpen: (t: Take) => void; startRank?: number; showRank?: boolean }) {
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
            style={({ pressed }) => [s.tick, i > 0 && s.tickLine, pressed && s.pressed]}
          >
            {showRank && <Text style={s.rank}>{startRank + i}</Text>}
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
          hitSlop={{ top: 4, bottom: 4 }}
          style={({ pressed }) => [s.mover, pressed && { transform: [{ scale: 0.96 }] }]}
        >
          <AssetLogo id={a.id} size={22} />
          <Text style={[s.moverSym, oneLine]}>{a.symbol}</Text>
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
          <Pressable key={t.id} onPress={() => onOpen(t)} accessibilityRole="button" accessibilityLabel={`${takeTitle(t)}, ${called ? 'called it' : 'missed'}, ${signed(g)}`} style={({ pressed }) => [s.tick, i > 0 && s.tickLine, pressed && s.pressed]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[s.tickTitle, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
              <Text style={[s.small, oneLine]} numberOfLines={1}>@{t.authorHandle}</Text>
            </View>
            <View style={s.tickRight}>
              <Text style={[s.tickReturn, { color: tone(g) }]}>{signed(g)}</Text>
              <Verdict called={called} style={{ fontSize: 12, lineHeight: 16 }} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  small: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  tick: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.twoLine },
  pressed: { opacity: 0.6 },
  tickLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rank: { width: 16, fontFamily: fonts.bodySemi, fontSize: 13, color: colors.faint, textAlign: 'center', fontVariant: ['tabular-nums'] },
  tickTitle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  tickRight: { alignItems: 'flex-end', gap: 2 },
  tickReturn: { minWidth: 58, textAlign: 'right', fontFamily: fonts.bodySemi, fontSize: 15, fontVariant: ['tabular-nums'] },
  mover: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingLeft: 7, paddingRight: 12, borderRadius: 18, ...glassStyle('thin') },
  moverSym: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  moverPct: { fontFamily: fonts.bodySemi, fontSize: 13, fontVariant: ['tabular-nums'] },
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
export function HotNow({ takes, onOpen, now = Date.now(), boxed = false }: { takes: Take[]; onOpen: (t: Take) => void; now?: number; boxed?: boolean }) {
  const hot = hotItems(takes, now);
  if (!hot.length) return null;
  const Wrap = boxed ? ListCard : View;
  return (
    <Wrap>
      {hot.map(({ take: t, why, move }, i) => (
        <Pressable
          key={t.id}
          onPress={() => onOpen(t)}
          accessibilityRole="button"
          accessibilityLabel={`${takeTitle(t)}. ${why}. ${signed(move)} today`}
          style={({ pressed }) => [s.tick, i > 0 && s.tickLine, pressed && s.pressed]}
        >
          <CallLogo take={t} size={30} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.tickTitle, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
            <Text style={[s.small, oneLine]} numberOfLines={1}>{why}</Text>
          </View>
          <View style={s.tickRight}>
            <Text style={[s.tickReturn, { color: tone(move) }]}>{signed(move)}</Text>
            <Text style={[s.small, oneLine]}>today</Text>
          </View>
        </Pressable>
      ))}
    </Wrap>
  );
}

/** The rows Hot now would show (empty on a quiet day). */
export function hotItems(takes: Take[], now = Date.now()): Hot[] {
  return takes
    .map((t): Hot => {
      const move = todayMove(t);
      const last = t.updates?.[t.updates.length - 1];
      const fresh = last && now - new Date(last.at).getTime() < DAY;
      const why = fresh ? `Update: ${last.text}` : `@${t.authorHandle}`;
      return { take: t, why, move, score: Math.abs(move) + (fresh ? 3 : 0) };
    })
    .filter((h) => h.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}

