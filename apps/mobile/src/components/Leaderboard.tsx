import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Group, MiniButton } from '@/components/ui';
import { LineChart } from '@/components/LineChart';
import { compact, pct } from '@/lib/format';
import type { MyStanding, SeasonStat } from '@/lib/seasons';
import { colors, fonts, radius, space, oneLine } from '@/lib/theme';

const tone = (n: number) => (n >= 0 ? colors.gain : colors.loss);
const hit = (h: number | null) => (h === null ? '–' : `${Math.round(h * 100)}%`);
const callsLabel = (n: number) => `${n} ${n === 1 ? 'call' : 'calls'}`;

/** Rank numeral: plain digits, the top three in the accent colour. */
function Rank({ n }: { n: number }) {
  return <Text style={[s.rank, n <= 3 && { color: colors.accent }]}>{n}</Text>;
}

/** Follow is a soft button; once you follow, it goes quiet and says so. */
export function FollowButton({ handle, on, onPress }: { handle: string; on: boolean; onPress: () => void }) {
  return <MiniButton tone={on ? 'quiet' : 'soft'} label={on ? 'Following' : 'Follow'} onPress={onPress} accessibilityLabel={on ? `Unfollow @${handle}` : `Follow @${handle}`} selected={on} />;
}

const displayName = (r: SeasonStat) => (r.name && r.name !== r.handle ? r.name : `@${r.handle}`);

const rowLabel = (rank: number, r: SeasonStat) =>
  `#${rank} @${r.handle}, ${pct(r.returnPct)}, ${callsLabel(r.calls)}${r.hitRate === null ? '' : `, ${hit(r.hitRate)} hit rate`}, ${r.backersGained} backers gained`;

export function Leaderboard({ rows, desktop, following, onFollow, onOpen }: {
  rows: SeasonStat[];
  desktop: boolean;
  following: Record<string, unknown>;
  onFollow: (handle: string) => void;
  onOpen: (handle: string) => void;
}) {
  if (desktop) {
    return (
      <View style={s.table}>
        <View style={[s.tr, s.thead]}>
          <Text style={[s.th, s.cRank]}>#</Text>
          <Text style={[s.th, s.cWho]}>Caller</Text>
          <Text style={[s.th, s.cSpark]} />
          <Text style={[s.th, s.cNum]}>Return</Text>
          <Text style={[s.th, s.cNum]}>Calls</Text>
          <Text style={[s.th, s.cNum]}>Hit rate</Text>
          <Text style={[s.th, s.cNum]}>Backers</Text>
          <View style={s.cFollow} />
        </View>
        {rows.map((r, i) => (
          <View key={r.handle} style={[s.tr, i > 0 && s.divider, i < 3 && s.podiumRow]}>
            <Pressable onPress={() => onOpen(r.handle)} accessibilityRole="button" accessibilityLabel={rowLabel(i + 1, r)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.trMain, (hovered || pressed) && { opacity: pressed ? 0.7 : 0.85 }]}>
              <View style={s.cRank}><Rank n={i + 1} /></View>
              <View style={[s.cWho, s.who]}>
                <Avatar name={r.handle} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.handle, oneLine]} numberOfLines={1}>@{r.handle}</Text>
                  <Text style={[s.meta, oneLine]} numberOfLines={1}>{r.name}</Text>
                </View>
              </View>
              <View style={s.cSpark}><LineChart data={r.series} height={32} color={tone(r.returnPct)} fill={false} /></View>
              <Text style={[s.td, s.cNum, s.ret, { color: tone(r.returnPct) }]}>{pct(r.returnPct)}</Text>
              <Text style={[s.td, s.cNum]}>{r.calls}</Text>
              <Text style={[s.td, s.cNum]}>{hit(r.hitRate)}</Text>
              <Text style={[s.td, s.cNum]}>+{compact(r.backersGained)}</Text>
            </Pressable>
            <View style={s.cFollow}><FollowButton handle={r.handle} on={Boolean(following[r.handle])} onPress={() => onFollow(r.handle)} /></View>
          </View>
        ))}
      </View>
    );
  }

  return (
    <Group>
      {rows.map((r, i) => (
        <View key={r.handle} style={[s.row, i > 0 && s.divider]}>
          <Pressable onPress={() => onOpen(r.handle)} accessibilityRole="button" accessibilityLabel={rowLabel(i + 1, r)} style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.7 }]}>
            <View style={s.rankBox}><Rank n={i + 1} /></View>
            <Avatar name={r.handle} size={36} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[s.handle, oneLine]} numberOfLines={1}>{displayName(r)}</Text>
              <Text style={[s.meta, oneLine]} numberOfLines={1}>
                <Text style={[s.ret, { color: tone(r.returnPct) }]}>{pct(r.returnPct)}</Text> · {callsLabel(r.calls)}
              </Text>
            </View>
            <View style={s.sparkPhone}><LineChart data={r.series} height={28} color={tone(r.returnPct)} fill={false} /></View>
          </Pressable>
          <FollowButton handle={r.handle} on={Boolean(following[r.handle])} onPress={() => onFollow(r.handle)} />
        </View>
      ))}
    </Group>
  );
}

/** Your row: where you stand this season, or how to get on the board. */
export function MyRow({ me, handle, onOpen }: { me: MyStanding | null; handle: string; onOpen?: () => void }) {
  if (!me) {
    return (
      <Pressable onPress={onOpen} disabled={!onOpen} accessibilityRole="button" accessibilityLabel="You're not ranked yet. Make a call to join this season" style={({ pressed }) => [s.rowMain, s.mine, pressed && { opacity: 0.7 }]}>
        <View style={s.rankBox}><Text style={s.rank}>–</Text></View>
        <Avatar name={handle} size={32} />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text style={[s.handle, oneLine]} numberOfLines={1}>You</Text>
          <Text style={[s.meta, oneLine]} numberOfLines={1}>Make a call to join this season</Text>
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={onOpen} disabled={!onOpen} accessibilityRole="button" accessibilityLabel={`You, #${me.rank}, ${pct(me.returnPct)}, ${callsLabel(me.calls)}`} style={({ pressed }) => [s.rowMain, s.mine, pressed && { opacity: 0.7 }]}>
      <View style={s.rankBox}><Text style={[s.rank, { color: colors.ink }]}>{me.rank}</Text></View>
      <Avatar name={handle} size={32} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={[s.handle, oneLine]} numberOfLines={1}>You</Text>
        <Text style={[s.meta, oneLine]} numberOfLines={1}>{callsLabel(me.calls)}</Text>
      </View>
      <View style={s.sparkPhone}><LineChart data={me.series} height={28} color={tone(me.returnPct)} fill={false} /></View>
      <Text style={[s.ret, s.myRet, { color: tone(me.returnPct) }]}>{pct(me.returnPct)}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.md, paddingHorizontal: space.lg },
  mine: { minHeight: 56, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rankBox: { width: 22, alignItems: 'center' },
  rank: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.muted, textAlign: 'center', fontVariant: ['tabular-nums'] },
  handle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  ret: { fontFamily: fonts.bodySemi, fontVariant: ['tabular-nums'] },
  myRet: { width: 60, textAlign: 'right', fontSize: 15 },
  sparkPhone: { width: 52 },

  // Desktop table
  table: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', boxShadow: '0 1px 2px rgba(16,24,40,0.04)' },
  thead: { minHeight: 40, paddingVertical: 0, borderBottomWidth: 1, borderBottomColor: colors.line },
  tr: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.lg, minHeight: 64 },
  trMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.lg, alignSelf: 'stretch' },
  podiumRow: { backgroundColor: 'rgba(11,115,102,0.025)' },
  th: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.muted },
  td: { fontFamily: fonts.body, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
  cRank: { width: 24, alignItems: 'center', textAlign: 'center' },
  cWho: { flex: 1, minWidth: 0 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cSpark: { width: 120 },
  cNum: { width: 72, textAlign: 'right' },
  cFollow: { width: 100, alignItems: 'flex-end' },
});
