import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Avatar, Screen, TopBar } from '@/components/ui';
import { MarketCard, ResolvedList, SectionHead } from '@/components/Markets';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { MAKER_SHARE_PCT, makerEarnings, makerRecord } from '@/lib/rewards';
import { usd } from '@/lib/format';
import { colors, fonts, space, type } from '@/lib/theme';

/** A maker's public page: track record, what they've earned, their takes. */
export default function Maker() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const { trending, resolved, following, toggleFollow, setAutoCopy, copyTake, resetDraft, updateDraft } = useStore();
  const follow = following[handle];
  const live = trending.filter((t) => t.authorHandle === handle);
  const settled = resolved.filter((t) => t.authorHandle === handle);
  const r = makerRecord(handle);
  const name = r.name;
  const total = r.called + r.missed;
  const backers = live.reduce((s, t) => s + t.copies, 0);

  const open = (t: Take) => router.push(`/take/${t.id}`);
  const copy = useBelieve();
  const doubt = (t: Take) => {
    resetDraft();
    updateDraft({ text: `${t.text}? I don't buy it` });
    router.push('/take/new');
  };

  return (
    <Screen>
      <TopBar />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Avatar name={name} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={type.h2}>{name}</Text>
          <Text style={type.small}>@{handle} · {(r.followers + (follow ? 1 : 0)).toLocaleString()} followers</Text>
        </View>
        <Pressable onPress={() => toggleFollow(handle)} accessibilityRole="button" style={({ pressed }) => [s.follow, follow && s.following, pressed && { opacity: 0.8 }]}>
          <Text style={[s.followText, follow && { color: colors.ink }]}>{follow ? 'Following' : 'Follow'}</Text>
        </Pressable>
      </View>

      <View style={s.stats}>
        <Stat value={total ? `${Math.round((r.called / total) * 100)}%` : '—'} label={total ? `called ${r.called} of ${total}` : 'no calls settled'} />
        <Stat value={usd(makerEarnings(handle, live), { cents: false })} label="earned from backers" />
        <Stat value={backers.toLocaleString()} label="backing now" />
      </View>
      <View style={s.copy}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={type.h3}>Auto-copy {name.split(' ')[0]}’s calls</Text>
            <Text style={type.small}>{follow?.autoCopyUsd ? `${usd(follow.autoCopyUsd, { cents: false })} into each new call` : 'Back every new call they make'}</Text>
          </View>
          <Switch value={Boolean(follow?.autoCopyUsd)} onChange={(on) => setAutoCopy(handle, on ? 20 : 0)} />
        </View>
        {follow?.autoCopyUsd ? (
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {[10, 20, 50].map((a) => (
              <Pressable key={a} onPress={() => setAutoCopy(handle, a)} accessibilityRole="button" aria-pressed={follow.autoCopyUsd === a} style={[s.amt, follow.autoCopyUsd === a && s.amtOn]}>
                <Text style={[s.amtText, follow.autoCopyUsd === a && { color: colors.white }]}>${a}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <Text style={type.small}>Makers earn {MAKER_SHARE_PCT}% a year of what backers put in. Auto-copy follows them too.</Text>

      {live.length > 0 && (
        <View style={{ gap: space.sm }}>
          <SectionHead title="Live calls" />
          <View style={s.flat}>
            {live.map((t, i) => <MarketCard key={t.id} first={i === 0} take={t} onOpen={() => open(t)} onBelieve={() => copy(t)} onDoubt={() => doubt(t)} />)}
          </View>
        </View>
      )}

      {settled.length > 0 && (
        <View style={{ gap: space.sm }}>
          <SectionHead title="Settled" />
          <ResolvedList takes={settled} onOpen={open} />
        </View>
      )}
    </Screen>
  );
}

function Switch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" aria-checked={value} hitSlop={6} style={[s.track, value && { backgroundColor: colors.gain }]}>
      <View style={[s.knob, value && { transform: [{ translateX: 20 }] }]} />
    </Pressable>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={[type.small, { fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  follow: { height: 34, paddingHorizontal: 16, borderRadius: 17, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  following: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  followText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.white },
  copy: { gap: space.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14 },
  track: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.line, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white },
  amt: { flex: 1, height: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  amtOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  amtText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  stats: { flexDirection: 'row', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  statValue: { fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink, fontVariant: ['tabular-nums'] },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
});
