import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Group, MiniButton } from '@/components/ui';
import { LineChart } from '@/components/LineChart';
import { compact, pct } from '@/lib/format';
import type { MyStanding, SeasonStat } from '@/lib/seasons';
import { colors, fonts, radius, space, oneLine, gainTone } from '@/lib/theme';

const tone = gainTone;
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

export function Leaderboard({ rows, desktop, following, onFollow, onOpen, me }: {
  rows: SeasonStat[];
  desktop: boolean;
  following: Record<string, unknown>;
  onFollow: (handle: string) => void;
  onOpen: (handle: string) => void;
  /** Your standing, ranked in place among everyone else (phone). */
  me?: { handle: string; standing: MyStanding; onOpen?: () => void };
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

  // You sit in the list at your rank; everyone below moves down one, so no two rows share a number.
  const at = me ? Math.min(rows.length, me.standing.rank - 1) : -1;
  const list: ({ kind: 'them'; r: SeasonStat } | { kind: 'me' })[] = rows.map((r) => ({ kind: 'them', r }));
  if (me) list.splice(at, 0, { kind: 'me' });
  return (
    <Group>
      {list.map((item, i) =>
        item.kind === 'me' && me ? (
          <View key="me" style={[s.youRow, i > 0 && s.divider]}>
            <MyRow me={me.standing} handle={me.handle} rank={i + 1} onOpen={me.onOpen} />
          </View>
        ) : item.kind === 'them' ? (
          <View key={item.r.handle} style={[s.row, i > 0 && s.divider]}>
            <Pressable onPress={() => onOpen(item.r.handle)} accessibilityRole="button" accessibilityLabel={rowLabel(i + 1, item.r)} style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.7 }]}>
              <View style={s.rankBox}><Rank n={i + 1} /></View>
              <Avatar name={item.r.handle} size={36} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={[s.handle, oneLine]} numberOfLines={1}>{displayName(item.r)}</Text>
                <Text style={[s.meta, oneLine]} numberOfLines={1}>
                  <Text style={[s.ret, { color: tone(item.r.returnPct) }]}>{pct(item.r.returnPct)}</Text> · {callsLabel(item.r.calls)}
                </Text>
              </View>
              <View style={s.sparkPhone}><LineChart data={item.r.series} height={28} color={tone(item.r.returnPct)} fill={false} /></View>
            </Pressable>
            <FollowButton handle={item.r.handle} on={Boolean(following[item.r.handle])} onPress={() => onFollow(item.r.handle)} />
          </View>
        ) : null,
      )}
    </Group>
  );
}

/** Your row: where you stand this season, or how to get on the board. */
export function MyRow({ me, handle, onOpen, rank }: { me: MyStanding | null; handle: string; onOpen?: () => void; /** Your place in the list it sits in, when that differs from `me.rank`. */ rank?: number }) {
  if (!me) {
    return (
      <Pressable onPress={onOpen} disabled={!onOpen} accessibilityRole="button" accessibilityLabel="You're not ranked yet. Make a call to join this season" style={({ pressed }) => [s.rowMain, s.mine, pressed && { opacity: 0.7 }]}>
        <View style={s.rankBox}><Text style={s.rank}>–</Text></View>
        <Avatar name={handle} size={36} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={[s.handle, oneLine]} numberOfLines={1}>You</Text>
          <Text style={[s.meta, oneLine]} numberOfLines={1}>Make a call to join this season</Text>
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={onOpen} disabled={!onOpen} accessibilityRole="button" accessibilityLabel={`You, #${rank ?? me.rank}, ${pct(me.returnPct)}, ${callsLabel(me.calls)}`} style={({ pressed }) => [s.rowMain, s.mine, pressed && { opacity: 0.7 }]}>
      <View style={s.rankBox}><Text style={[s.rank, { color: colors.ink }]}>{rank ?? me.rank}</Text></View>
      <Avatar name={handle} size={36} />
      {/* The same layout as everyone else's row, with nothing to follow on the right. */}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[s.handle, oneLine]} numberOfLines={1}>You</Text>
        <Text style={[s.meta, oneLine]} numberOfLines={1}>
          <Text style={[s.ret, { color: tone(me.returnPct) }]}>{pct(me.returnPct)}</Text> · {callsLabel(me.calls)}
        </Text>
      </View>
      <View style={s.sparkPhone}><LineChart data={me.series} height={28} color={tone(me.returnPct)} fill={false} /></View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.md, paddingHorizontal: space.lg },
  youRow: { backgroundColor: colors.accentSoft },
  mine: { minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rankBox: { width: 22, alignItems: 'center' },
  rank: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.muted, textAlign: 'center', fontVariant: ['tabular-nums'] },
  handle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  ret: { fontFamily: fonts.bodySemi, fontVariant: ['tabular-nums'] },
  sparkPhone: { width: 40 },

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
