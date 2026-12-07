import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Avatar, Screen, TextTabs, TopBar } from '@/components/ui';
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
    updateDraft({ text: `I doubt it: ${t.text}` });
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
        <Pressable onPress={() => toggleFollow(handle)} accessibilityRole="button" hitSlop={5} style={({ pressed }) => [s.follow, follow && s.following, pressed && { opacity: 0.8 }]}>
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
          <Switch label={`Auto-copy ${name.split(' ')[0]}’s calls`} value={Boolean(follow?.autoCopyUsd)} onChange={(on) => setAutoCopy(handle, on ? 20 : 0)} />
        </View>
        {follow?.autoCopyUsd ? (
          <TextTabs size={15} options={[10, 20, 50].map((a) => ({ key: a, label: `$${a}` }))} value={follow.autoCopyUsd} onChange={(a) => setAutoCopy(handle, a)} />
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

function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" aria-checked={value} accessibilityLabel={label} hitSlop={6} style={[s.track, value && { backgroundColor: colors.accent }]}>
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
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  stats: { flexDirection: 'row', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  statValue: { fontFamily: fonts.bodyBold, fontSize: 20, color: colors.ink, fontVariant: ['tabular-nums'] },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
});
