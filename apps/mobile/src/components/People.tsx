import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Group } from './ui';
import { FollowButton } from './Leaderboard';
import { useStore } from '@/state/store';
import { makerRecord, recordLabel } from '@/lib/rewards';
import { colors, fonts, oneLine, space } from '@/lib/theme';

/** One person: picture, name, record, and a Follow button. Tapping opens their page. */
export function PersonRow({ handle, first }: { handle: string; first?: boolean }) {
  const { following, toggleFollow, user } = useStore();
  const r = makerRecord(handle);
  const me = user?.handle === handle;
  return (
    <View style={[s.row, !first && s.line]}>
      <Pressable
        onPress={() => router.push(me ? '/profile' : `/maker/${handle}`)}
        accessibilityRole="button"
        accessibilityLabel={`${r.name}, @${handle}, ${recordLabel(r)}`}
        style={({ pressed }) => [s.main, pressed && { opacity: 0.7 }]}
      >
        <Avatar name={handle} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.name, oneLine]} numberOfLines={1}>{r.name === handle ? `@${handle}` : r.name}</Text>
          <Text style={[s.meta, oneLine]} numberOfLines={1}>@{handle} · {recordLabel(r)}</Text>
        </View>
      </Pressable>
      {!me && <FollowButton handle={handle} on={Boolean(following[handle])} onPress={() => toggleFollow(handle)} />}
    </View>
  );
}

/** A list of people in a frosted group. */
export function PeopleList({ handles }: { handles: string[] }) {
  return (
    <Group style={{ paddingHorizontal: space.lg }}>
      {handles.map((h, i) => <PersonRow key={h} handle={h} first={i === 0} />)}
    </Group>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minWidth: 0 },
  name: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginTop: 1 },
});
