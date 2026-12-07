import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { Avatar, EmptyState, Screen, Stat, TextTabs, TopBar } from '@/components/ui';
import { SectionHead, ago } from '@/components/Markets';
import { CallMarketCard } from '@/components/ExploreMarket';
import { SettledList } from '@/components/ExploreFeed';
import { takeTitle } from '@/lib/themes';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { makerEarnings, makerRecord } from '@/lib/rewards';
import { usd } from '@/lib/format';
import { useDesktop } from '@/lib/layout';
import { TwoColumn } from '@/components/SidePanel';
import { colors, fonts, space, type, oneLine } from '@/lib/theme';
import { useRequireSignIn } from '@/lib/requireSignIn';

/** A maker's public page: track record, what they've earned, their takes. */
function MakerScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const desktop = useDesktop();
  const { trending, resolved, following, toggleFollow, setAutoCopy, copyTake, resetDraft, updateDraft } = useStore();
  const follow = following[handle];
  const live = trending.filter((t) => t.authorHandle === handle);
  const settled = resolved.filter((t) => t.authorHandle === handle);
  const r = makerRecord(handle);
  const name = r.name;
  const total = r.called + r.missed;
  const backers = live.reduce((s, t) => s + t.copies, 0);
  const first = name.split(' ')[0];
  const followers = (r.followers + (follow ? 1 : 0)).toLocaleString();
  const notes = live
    .flatMap((t) => (t.updates ?? []).map((u) => ({ ...u, take: t })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 5);

  const open = (t: Take) => router.push(`/take/${t.id}`);
  const copy = useBelieve();
  const doubt = (t: Take) => {
    resetDraft();
    updateDraft({ text: `I doubt it: ${t.text}` });
    router.push('/take/new');
  };

  const header = (
    <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar name={handle} size={64} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[type.h2, oneLine]} numberOfLines={1} accessibilityRole="header">{name}</Text>
            <Text style={[type.small, s.nums, oneLine]} numberOfLines={1}>@{handle} · {followers} followers</Text>
          </View>
          <Pressable onPress={() => toggleFollow(handle)} accessibilityRole="button" accessibilityLabel={follow ? `Unfollow @${handle}` : `Follow @${handle}`} accessibilityState={{ selected: Boolean(follow) }} hitSlop={5} style={({ pressed }) => [s.follow, follow && s.following, pressed && s.pressed]}>
            <Text style={[s.followText, follow && { color: colors.accent }]}>{follow ? 'Following' : 'Follow'}</Text>
          </Pressable>
        </View>
    </>
  );
  const record = (
    <>
        <View style={s.stats}>
          <Stat value={total ? `${Math.round((r.called / total) * 100)}%` : '—'} label="hit rate" />
          <Stat value={usd(makerEarnings(handle, live), { cents: false })} label="est. earned" />
          <Stat value={backers.toLocaleString()} label="backing" />
        </View>

        {/* The record itself, one mark per settled call, so "9 of 13" can be seen, not just read. */}
        {total > 0 && (
          <View style={{ gap: space.sm }} accessible accessibilityLabel={`Record: ${r.called} called, ${r.missed} missed`}>
            <SectionHead title="Record" />
            <View style={s.marks}>
              {Array.from({ length: total }, (_, i) => (
                <View key={i} style={[s.mark, i < r.called ? s.markHit : s.markMiss]} />
              ))}
            </View>
            <Text style={[type.small, s.nums]}>{r.called} called · {r.missed} missed</Text>
          </View>
        )}
    </>
  );
  const rest = (
    <>
        <View style={s.copy}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={type.h3}>Back {first}’s new calls</Text>
              <Text style={[type.small, s.nums]}>{follow?.autoCopyUsd ? `${usd(follow.autoCopyUsd, { cents: false })} into each new call` : 'A set amount into each new call'}</Text>
            </View>
            <Switch label={`Back ${first}’s new calls`} value={Boolean(follow?.autoCopyUsd)} onChange={(on) => setAutoCopy(handle, on ? 20 : 0)} />
          </View>
          {follow?.autoCopyUsd ? (
            <TextTabs size={15} options={[10, 20, 50].map((a) => ({ key: a, label: `$${a}` }))} value={follow.autoCopyUsd} onChange={(a) => setAutoCopy(handle, a)} />
          ) : null}
        </View>

        {notes.length > 0 && (
          <View style={{ gap: space.sm }}>
            <SectionHead title="Updates" />
            <View>
              {notes.map((n, i) => (
                <Pressable key={n.take.id + n.at} onPress={() => open(n.take)} accessibilityRole="button" accessibilityLabel={`Update on ${takeTitle(n.take)}: ${n.text}`} style={({ pressed }) => [s.note, i > 0 && s.noteLine, pressed && s.pressed]}>
                  <Text style={[s.noteHead, oneLine]} numberOfLines={1}>{takeTitle(n.take)} · {ago(n.at)}</Text>
                  <Text style={s.noteText}>{n.text}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {live.length > 0 && (
          <View style={{ gap: space.md }}>
            <SectionHead title="Live calls" />
            {live.map((t) => (
              <CallMarketCard key={t.id} take={t} onOpen={() => open(t)} onBelieve={() => copy(t)} onDoubt={() => doubt(t)} onShare={() => router.push(`/take/share?id=${t.id}`)} />
            ))}
          </View>
        )}

        {live.length === 0 && settled.length === 0 && <EmptyState title={`@${handle} has no calls yet.`} />}

        {settled.length > 0 && (
          <View style={{ gap: space.sm }}>
            <SectionHead title="Settled" />
            <SettledList takes={settled} onOpen={open} />
          </View>
        )}
    </>
  );

  return (
    <Screen wide={desktop}>
      <TopBar />

      {desktop ? (
        <TwoColumn
          main={
            <>
              {header}
              {rest}
            </>
          }
          rail={record}
        />
      ) : (
        <>
          {header}
          {record}
          {rest}
        </>
      )}
    </Screen>
  );
}

function Switch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" aria-checked={value} accessibilityState={{ checked: value }} accessibilityLabel={label} hitSlop={8} style={[s.track, value && { backgroundColor: colors.accent }]}>
      <View style={[s.knob, value && { transform: [{ translateX: 20 }] }]} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  note: { gap: 3, paddingVertical: 12, borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: space.md },
  noteLine: { marginTop: space.xs },
  pressed: { opacity: 0.7 },
  nums: { fontVariant: ['tabular-nums'] },
  noteHead: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accent },
  noteText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  follow: { height: 34, paddingHorizontal: 16, borderRadius: 17, borderWidth: 1, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  following: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  followText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  marks: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  mark: { width: 14, height: 14, borderRadius: 3 },
  markHit: { backgroundColor: colors.gain },
  markMiss: { backgroundColor: colors.lossSoft, borderWidth: 1, borderColor: colors.loss },
  copy: { gap: space.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: space.md + 2 },
  track: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.line, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  stats: { flexDirection: 'row', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
});

// Phones sign in first; desktop guests can browse.
export default function Maker() {
  const gate = useRequireSignIn({ desktopGuests: true });
  return gate ?? <MakerScreen />;
}
