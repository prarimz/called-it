import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Avatar, EmptyState, Group, Row, Screen, TextTabs, Toggle, TopBar } from '@/components/ui';
import { CallPosts, OtherCalls, SectionHead } from '@/components/CallList';
import { FollowButton } from '@/components/Leaderboard';
import { RecordMarks } from '@/components/RecordMarks';
import { takeTitle } from '@/lib/themes';
import { useStore } from '@/state/store';
import { makerEarnings, makerRecord } from '@/lib/rewards';
import { gainPct, usd } from '@/lib/format';
import { makerOf, verdictOf } from '@/lib/perf';
import type { Take } from '@called-it/shared';
import { allTakes } from '@/lib/newsReads';
import { topicOf } from '@/lib/topics';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';
import { useRequireSignIn } from '@/lib/requireSignIn';

type Tab = 'live' | 'settled';

const ago = (iso: string) => {
  const h = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 3600000));
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
};

/** Someone's public page, laid out like your own Profile: who, record, updates, calls. */
function MakerScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const store = useStore();
  const { trending, resolved, following, toggleFollow, setAutoCopy, takes } = store;
  const [tab, setTab] = useState<Tab>('live');
  const follow = following[handle];
  const live = trending.filter((t) => t.authorHandle === handle).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const settled = resolved.filter((t) => t.authorHandle === handle);
  const r = makerRecord(handle);
  const total = r.called + r.missed;
  const backers = live.reduce((s, t) => s + t.copies, 0);
  const first = r.name.split(' ')[0];
  const all = allTakes(store);
  const theirs = [...live, ...settled];
  // Best call so far: the biggest move, live or settled.
  // A settled call that missed isn't anyone's best, even if it went up: called ones first, then live.
  const byGain = (a: Take, b: Take) => gainPct(b.investedUsd, b.valueUsd) - gainPct(a.investedUsd, a.valueUsd);
  const best = settled.filter((t) => verdictOf(t)).sort(byGain)[0] ?? live.filter((t) => t.valueUsd > t.investedUsd).sort(byGain)[0];
  const bestG = best ? gainPct(best.investedUsd, best.valueUsd) : 0;
  const topics = [...new Set(theirs.map((t) => topicOf(t)?.label).filter((x): x is string => Boolean(x)))].slice(0, 3);
  // You and them: calls of theirs you back or doubt.
  const backing = takes.filter((t) => t.copiedFromId && t.side !== 'short' && makerOf(t, all) === handle).length;
  const doubting = takes.filter((t) => t.side === 'short' && makerOf(t, all) === handle).length;
  const you = [backing ? `backing ${backing === 1 ? 'one call' : `${backing} calls`}` : '', doubting ? `doubting ${doubting === 1 ? 'one' : doubting}` : ''].filter(Boolean).join(' · ');
  // Auto-back cost at their pace: new calls over the last 90 days.
  const recent = theirs.filter((t) => Date.now() - Date.parse(t.createdAt) < 90 * 86_400_000).length;
  const perMonth = recent / 3;
  const notes = live
    .flatMap((t) => (t.updates ?? []).map((u) => ({ ...u, take: t })))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 3);

  return (
    <Screen>
      <TopBar />

      <View style={{ gap: space.md }}>
        <View style={s.who}>
          <Avatar name={handle} size={64} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.h2, oneLine]} numberOfLines={1} accessibilityRole="header">{r.name}</Text>
            <Text style={[type.small, oneLine]} numberOfLines={1}>@{handle}</Text>
          </View>
          <FollowButton handle={handle} on={Boolean(follow)} onPress={() => toggleFollow(handle)} />
        </View>
        <Text style={s.count}>
          {(r.followers + (follow ? 1 : 0)).toLocaleString()} <Text style={s.countLabel}>followers</Text>
          {'   '}
          {backers.toLocaleString()} <Text style={s.countLabel}>backing their calls</Text>
        </Text>
      </View>

      <Group style={{ flexDirection: 'row' }}>
        <Cell label="Called it" value={total ? `${r.called} of ${total}` : '—'} />
        <Cell label="Live calls" value={String(live.length)} line />
        <Cell label="Earned" value={usd(makerEarnings(handle, live), { cents: false })} line />
      </Group>

      {/* The record, one mark per settled call, so "9 of 13" can be seen as well as read. */}
      {total > 0 && <View style={{ marginTop: -space.sm }}><RecordMarks called={r.called} missed={r.missed} /></View>}

      {(best || topics.length > 0 || you) && (
        <Group>
          {best && (
            <Row first onPress={() => router.push(`/take/${best.id}`)} accessibilityLabel={`Best call: ${takeTitle(best)}, ${bestG >= 0 ? 'up' : 'down'} ${Math.abs(bestG).toFixed(1)}%`}>
              <Text style={[type.body, { fontSize: 15 }]}>Best call</Text>
              <Text style={[type.small, oneLine, { flex: 1, textAlign: 'right', color: colors.ink }]} numberOfLines={1}>{takeTitle(best)}</Text>
              <Text style={[type.small, { color: bestG >= 0 ? colors.gain : colors.loss, fontFamily: fonts.bodySemi, fontVariant: ['tabular-nums'] }]}>{`${bestG >= 0 ? '+' : '−'}${Math.abs(bestG).toFixed(1)}%`}</Text>
            </Row>
          )}
          {topics.length > 0 && (
            <Row first={!best} accessibilityLabel={`${first} calls ${topics.join(', ')}`}>
              <Text style={[type.body, { fontSize: 15 }]}>Calls</Text>
              <Text style={[type.small, oneLine, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>{topics.join(' · ')}</Text>
            </Row>
          )}
          {you ? (
            <Row first={!best && !topics.length} accessibilityLabel={`You and ${first}: ${you}`}>
              <Text style={[type.body, { fontSize: 15 }]}>You and {first}</Text>
              <Text style={[type.small, oneLine, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>{you}</Text>
            </Row>
          ) : null}
        </Group>
      )}

      {follow ? (
        <Group style={{ paddingHorizontal: space.lg }}>
          <Toggle
            label={`Back ${first}’s new calls`}
            hint={follow.autoCopyUsd
              ? `${usd(follow.autoCopyUsd, { cents: false })} goes into each new call${perMonth > 0 ? `, about ${usd(Math.max(follow.autoCopyUsd, Math.round(perMonth * follow.autoCopyUsd)), { cents: false })} a month at ${first}’s pace` : ''}`
              : 'Put a set amount into each new call'}
            value={Boolean(follow.autoCopyUsd)}
            onChange={(on) => setAutoCopy(handle, on ? 20 : 0)}
          />
          {follow.autoCopyUsd ? (
            <View style={{ paddingBottom: space.md }}>
              <TextTabs size={15} options={[10, 20, 50].map((a) => ({ key: a, label: `$${a}` }))} value={follow.autoCopyUsd} onChange={(a) => setAutoCopy(handle, a)} />
            </View>
          ) : null}
        </Group>
      ) : null}

      {notes.length > 0 && (
        <View>
          <SectionHead title="Latest updates" />
          <Group>
            {notes.map((n, i) => (
              <Row key={n.take.id + n.at} first={i === 0} onPress={() => router.push(`/take/${n.take.id}`)} accessibilityLabel={`Update on ${takeTitle(n.take)}: ${n.text}`} style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[s.noteHead, oneLine]} numberOfLines={1}>{takeTitle(n.take)} · {ago(n.at)}</Text>
                  <Text style={s.noteText}>{n.text}</Text>
                </View>
              </Row>
            ))}
          </Group>
        </View>
      )}

      <View style={{ gap: space.md }}>
        <TextTabs
          size={15}
          options={[{ key: 'live' as Tab, label: `Live · ${live.length}` }, { key: 'settled' as Tab, label: `Settled · ${settled.length}` }]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'live' ? (
          live.length ? <CallPosts takes={live} /> : <EmptyState title={`No live calls from ${first}`} />
        ) : settled.length ? (
          <OtherCalls takes={settled} />
        ) : (
          <EmptyState title="Nothing settled yet" body={`${first}’s record fills in as calls end.`} />
        )}
      </View>
    </Screen>
  );
}

function Cell({ label, value, line }: { label: string; value: string; line?: boolean }) {
  return (
    <View style={[s.cell, line && { borderLeftWidth: 1, borderLeftColor: colors.line }]}>
      <Text style={type.meta}>{label}</Text>
      <Text style={s.cellValue}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  count: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  countLabel: { fontFamily: fonts.body, color: colors.muted },
  cell: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md, gap: 2 },
  cellValue: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23, color: colors.ink, fontVariant: ['tabular-nums'] },
  noteHead: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accent },
  noteText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});

// Phones sign in first; desktop guests can browse.
export default function Maker() {
  const gate = useRequireSignIn({ desktopGuests: true });
  return gate ?? <MakerScreen />;
}
