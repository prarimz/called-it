import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AmountPicker, Choices, Avatar, Button, EmptyState, Group, Row, Screen, TextTabs, Toggle, TopBar, TopicTags, StatCell } from '@/components/ui';
import { OtherCalls, SectionHead } from '@/components/CallList';
import { FollowButton } from '@/components/Leaderboard';
import { RecordMarks } from '@/components/RecordMarks';
import { takeTitle } from '@/lib/themes';
import { useStore } from '@/state/store';
import { Sheet } from '@/components/Sheet';
import type { Follow } from '@/lib/social';
import { makerEarnings, makerRecord } from '@/lib/rewards';
import { gainPct, recordPct, recordPts, runLength, usd } from '@/lib/format';
import { makerOf, verdictOf, vsMarket } from '@/lib/perf';
import type { Take } from '@called-it/shared';
import { allTakes } from '@/lib/newsReads';
import { topicOf } from '@/lib/topics';
import { colors, fonts, gainTone, oneLine, space, type } from '@/lib/theme';
import { useRequireSignIn } from '@/lib/requireSignIn';

type Tab = 'live' | 'settled';

/** "+12 pts vs S&P", short enough for a settled row's meta line. */
const vsPts = (t: Take) => {
  const v = vsMarket(t);
  return v ? `${v.ahead ? '+' : '−'}${Math.abs(v.pts).toFixed(0)} pts vs S&P` : null;
};
const monthYear = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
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
  const [autoSheet, setAutoSheet] = useState(false);
  const follow = following[handle];
  const live = trending.filter((t) => t.authorHandle === handle).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const settled = resolved.filter((t) => t.authorHandle === handle).sort((a, b) => b.resolvesAt.localeCompare(a.resolvesAt));
  const r = makerRecord(handle);
  // Real callers aren't in the sample records; use the name on their calls.
  const name = r.name === handle ? live[0]?.authorName ?? handle : r.name;
  const total = r.called + r.missed;
  const backers = live.reduce((s, t) => s + t.copies, 0);
  // How their calls actually did, from the settled list.
  const avgReturn = settled.length ? settled.reduce((s, t) => s + gainPct(t.investedUsd, t.valueUsd), 0) / settled.length : null;
  const leads = settled.map((t) => vsMarket(t)?.pts).filter((x): x is number => typeof x === 'number');
  const avgVs = leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : null;
  const first = name.split(' ')[0];
  const all = allTakes(store);
  const theirs = [...live, ...settled];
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
            <Text style={[type.h2, oneLine]} numberOfLines={1} accessibilityRole="header">{name}</Text>
            <Text style={[type.small, oneLine]} numberOfLines={1}>@{handle}</Text>
            <TopicTags topics={topics} />
          </View>
          <FollowButton handle={handle} on={Boolean(follow)} onPress={() => toggleFollow(handle)} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: 4 }}>
          <Text style={s.count}>{(r.followers + (follow ? 1 : 0)).toLocaleString()} <Text style={s.countLabel}>followers</Text></Text>
          <Text style={s.count}>{backers.toLocaleString()} <Text style={s.countLabel}>backing</Text></Text>
          <Text style={s.count}>{usd(makerEarnings(handle, live), { cents: false })} <Text style={s.countLabel}>from backers</Text></Text>
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <Group style={{ flexDirection: 'row' }}>
          <StatCell label="Called it" value={total ? `${r.called} of ${total}` : '—'}>
            {/* The record, one mark per settled call, so "9 of 13" can be seen as well as read. */}
            {total > 0 && <RecordMarks called={r.called} missed={r.missed} results={settled.map((t) => Boolean(verdictOf(t)))} />}
          </StatCell>
          <StatCell label="Avg return" value={recordPct(avgReturn)} tone={avgReturn === null ? undefined : gainTone(avgReturn)} line />
          <StatCell label="Avg vs S&P" value={recordPts(avgVs)} tone={avgVs === null ? undefined : gainTone(avgVs)} line />
        </Group>
      </View>

      {you ? (
        <Group>
          <Row first accessibilityLabel={`You and ${first}: ${you}`}>
            <Text style={[type.body, { fontSize: 15 }]}>You and {first}</Text>
            <Text style={[type.small, oneLine, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>{you}</Text>
          </Row>
        </Group>
      ) : null}

      {follow ? (
        <Group style={{ paddingHorizontal: space.lg }}>
          {/* Turning it on asks how much and how far; turning it off asks nothing. */}
          <Toggle
            label={`Back ${first}’s new calls`}
            hint={follow.autoCopyUsd ? `On · ${usd(follow.autoCopyUsd, { cents: false })} a call · ${follow.monthlyCapUsd === null ? 'no monthly limit' : `up to ${usd(follow.monthlyCapUsd, { cents: false })} a month`}` : 'Put a set amount into each new call'}
            value={Boolean(follow.autoCopyUsd)}
            onChange={(on) => (on ? setAutoSheet(true) : setAutoCopy(handle, 0))}
          />
          {follow.autoCopyUsd ? (
            <Pressable onPress={() => setAutoSheet(true)} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [{ alignSelf: 'flex-start', paddingBottom: space.md }, pressed && { opacity: 0.6 }]}>
              <Text style={s.edit}>Edit</Text>
            </Pressable>
          ) : null}
        </Group>
      ) : null}

      <View style={{ gap: space.md }}>
        <TextTabs
          size={15}
          options={[{ key: 'live' as Tab, label: `Live · ${live.length}` }, { key: 'settled' as Tab, label: `Settled · ${settled.length}` }]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'live' ? (
          live.length ? <OtherCalls takes={live} logo meta={(t) => `${t.copies.toLocaleString()} backing · ends ${monthYear(t.resolvesAt)}`} /> : <EmptyState title={`No live calls from ${first}`} />
        ) : settled.length ? (
          <OtherCalls takes={settled} logo meta={(t) => [monthYear(t.resolvesAt), runLength(t.createdAt, t.resolvesAt, true), vsPts(t)].filter(Boolean).join(' · ')} />
        ) : (
          <EmptyState title="Nothing settled yet" body={`${first}’s record fills in as calls end.`} />
        )}
      </View>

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
      <AutoBackSheet visible={autoSheet} name={first} perMonth={perMonth} current={follow} onClose={() => setAutoSheet(false)} onStart={(each, cap) => { setAutoCopy(handle, each, cap); setAutoSheet(false); }} />
    </Screen>
  );
}

const CAPS: { key: string; cap: number | null }[] = [{ key: '50', cap: 50 }, { key: '100', cap: 100 }, { key: '250', cap: 250 }, { key: 'none', cap: null }];

/** Auto-back, set up with limits before any money moves: how much a call, and how much a month at most. */
function AutoBackSheet({ visible, name, perMonth, current, onClose, onStart }: { visible: boolean; name: string; perMonth: number; current?: Follow; onClose: () => void; onStart: (each: number, cap: number | null) => void }) {
  const [each, setEach] = useState(20);
  const [cap, setCap] = useState('100');
  // Editing starts from what's set.
  useEffect(() => {
    if (!visible) return;
    setEach(current?.autoCopyUsd || 20);
    setCap(current?.autoCopyUsd ? CAPS.find((c) => c.cap === current.monthlyCapUsd)?.key ?? 'none' : '100');
  }, [visible, current]);
  const limit = CAPS.find((c) => c.key === cap)!.cap;
  const pace = perMonth > 0 ? Math.max(each, Math.round(perMonth * each)) : 0;
  return (
    <Sheet visible={visible} onClose={onClose} title={`Back ${name}’s new calls`}>
      <View style={{ gap: space.sm }}>
        <Text style={type.small}>Each new call</Text>
        <AmountPicker options={[10, 20, 50]} value={each} onChange={setEach} />
      </View>
      <View style={{ gap: space.sm }}>
        <Text style={type.small}>Monthly limit</Text>
        <Choices label="Limit" options={CAPS.map((c) => ({ key: c.key, label: c.cap === null ? 'No limit' : `$${c.cap}` }))} value={cap} onChange={setCap} />
      </View>
      <Text style={type.meta}>
        {pace > 0 ? `About ${usd(limit === null ? pace : Math.min(pace, limit), { cents: false })} a month at ${name}’s pace. ` : ''}Stops when your cash runs out. Turn it off any time.
      </Text>
      <Button label={current?.autoCopyUsd ? 'Save' : `Start backing ${name}`} disabled={!(each > 0)} onPress={() => onStart(each, limit)} />
      <Button label="Cancel" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}


const s = StyleSheet.create({
  edit: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  count: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  countLabel: { fontFamily: fonts.body, color: colors.muted },
  noteHead: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.accent },
  noteText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});

// Phones sign in first; desktop guests can browse.
export default function Maker() {
  const gate = useRequireSignIn({ desktopGuests: true });
  return gate ?? <MakerScreen />;
}
