import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Take } from '@called-it/shared';
import { CallLogo } from './AssetLogo';
import { Group, Row, Verdict } from './ui';
import { Icon } from './Icon';
import { takeTitle } from '@/lib/themes';
import { gainPct } from '@/lib/format';
import { verdictOf, vsShort } from '@/lib/perf';
import { believePct, FOR_YOU, timeLeft, TOPICS } from '@/lib/topics';
import { colors, fonts, oneLine, space, type, gainTone } from '@/lib/theme';

/**
 * Explore's lists. Every one is a grouped list of rows like Home's: the call's lead
 * logo, its title and one line of context, and the number on the right. Rows open the
 * call, where Back and Doubt live.
 */

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;
const tone = gainTone;
const DAY = 24 * 60 * 60 * 1000;

/** Topic filter: plain words in a row that scrolls to the screen edge; the picked one sits in a soft capsule. */
export function TopicChips({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const items = [{ key: FOR_YOU, label: 'All' }, ...TOPICS.map((t) => ({ key: t.key, label: t.label }))];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }} contentContainerStyle={{ paddingHorizontal: space.xl - 10, gap: 2 }}>
      {items.map((t) => {
        const on = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} hitSlop={{ top: 7, bottom: 7 }} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} style={({ pressed }) => [s.filter, on && s.filterOn, pressed && !on && { opacity: 0.6 }]}>
            <Text style={[s.filterText, on && s.filterTextOn]} numberOfLines={1}>{t.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Every call, as rows: total return over how many back it. Shows `page` rows, then "Show more". */
export function CallRows({ takes, onOpen, page = 8 }: { takes: Take[]; onOpen: (t: Take) => void; page?: number }) {
  const [shown, setShown] = useState(page);
  return (
    <Group>
      {takes.slice(0, shown).map((t, i) => {
        const g = gainPct(t.investedUsd, t.valueUsd);
        const back = believePct(t);
        return (
          <Row key={t.id} first={i === 0} style={s.top} onPress={() => onOpen(t)} accessibilityLabel={`${takeTitle(t)} by @${t.authorHandle}, ${signed(g)} total return${back !== null ? `, ${back}% back it` : ''}`}>
            <CallLogo take={t} size={32} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={s.title} numberOfLines={2}>{takeTitle(t)}</Text>
              <Text style={[type.meta, s.num, oneLine]} numberOfLines={1}>@{t.authorHandle} · {timeLeft(t.resolvesAt).replace(/^Ends/, 'ends')}</Text>
            </View>
            <View style={s.right}>
              <Text style={[s.value, { color: tone(g) }]}>{signed(g)}</Text>
              {back !== null && <Text style={[type.meta, s.num]}>{back}% back</Text>}
            </View>
          </Row>
        );
      })}
      {takes.length > shown && (
        <Row onPress={() => setShown((n) => n + page)} accessibilityLabel="Show more calls" style={{ minHeight: 48 }}>
          <Text style={[s.more, { flex: 1 }]}>Show more</Text>
          <Icon name="chevron-right" size={16} color={colors.faint} />
        </Row>
      )}
    </Group>
  );
}

/** Settled calls: the verdict, and the S&P line that explains it. */
export function SettledList({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  return (
    <Group>
      {takes.map((t, i) => {
        const called = Boolean(verdictOf(t));
        const g = gainPct(t.investedUsd, t.valueUsd);
        const v = vsShort(t);
        return (
          <Row key={t.id} first={i === 0} style={s.top} onPress={() => onOpen(t)} accessibilityLabel={`${takeTitle(t)}, ${called ? 'called it' : 'missed'}, ${signed(g)}${v ? `. ${v}` : ''}`}>
            <CallLogo take={t} size={32} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={s.title} numberOfLines={2}>{takeTitle(t)}</Text>
              <Text style={[type.meta, s.num, oneLine]} numberOfLines={1}>@{t.authorHandle}{v ? ` · ${v}` : ''}</Text>
            </View>
            <View style={s.right}>
              <Verdict called={called} style={s.verdict} />
              <Text style={[type.meta, s.num]}>{signed(g)}</Text>
            </View>
          </Row>
        );
      })}
    </Group>
  );
}

/** How much a call moved since its previous price point (about a day in the mock data). */
export function todayMove(t: Take): number {
  const h = t.history;
  if (h.length < 2 || h[h.length - 2] <= 0) return 0;
  return ((h[h.length - 1] - h[h.length - 2]) / h[h.length - 2]) * 100;
}

/** The first few words of an update, cut at a word. */
const gist = (text: string, max = 24) => {
  const first = text.split(/(?<=[.!?])\s/)[0];
  if (first.length <= max) return first.replace(/[.!?]$/, '');
  return `${first.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…`;
};

type Hot = { take: Take; why: string; move: number; score: number };

/** The calls worth a "Hot now" row: big moves today or a fresh update, top four. Empty on a quiet day. */
export function hotCalls(takes: Take[], now = Date.now()): Hot[] {
  return takes
    .map((t) => {
      const move = todayMove(t);
      const last = t.updates?.[t.updates.length - 1];
      const fresh = last && now - new Date(last.at).getTime() < DAY;
      const why = fresh ? `@${t.authorHandle} · ${gist(last.text)}` : `@${t.authorHandle}`;
      return { take: t, why, move, score: Math.abs(move) + (fresh ? 3 : 0) };
    })
    .filter((h) => h.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}

/** What's happening right now across calls: the fastest movers today and calls whose maker just posted an update. */
export function HotNow({ takes, onOpen, now = Date.now() }: { takes: Take[]; onOpen: (t: Take) => void; now?: number }) {
  const hot = hotCalls(takes, now);
  if (!hot.length) return null;
  return (
    <Group>
      {hot.map(({ take: t, why, move }, i) => (
        <Row key={t.id} first={i === 0} style={s.top} onPress={() => onOpen(t)} accessibilityLabel={`${takeTitle(t)}. ${why}. ${signed(move)} today`}>
          <CallLogo take={t} size={32} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={s.title} numberOfLines={2}>{takeTitle(t)}</Text>
            <Text style={[type.meta, oneLine]} numberOfLines={1}>{why}</Text>
          </View>
          <View style={s.right}>
            <Text style={[s.value, { color: tone(move) }]}>{signed(move)}</Text>
            <Text style={type.meta}>today</Text>
          </View>
        </Row>
      ))}
    </Group>
  );
}

const s = StyleSheet.create({
  filter: { height: 30, paddingHorizontal: 10, borderRadius: 15, justifyContent: 'center' },
  filterOn: { backgroundColor: colors.accentSoft },
  filterText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink, opacity: 0.75 },
  filterTextOn: { color: colors.accent, opacity: 1 },
  title: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  value: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, fontVariant: ['tabular-nums'] },
  verdict: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21 },
  right: { alignItems: 'flex-end', gap: 2 },
  // Titles wrap to two lines; logo and number line up with the first.
  top: { alignItems: 'flex-start' },
  num: { fontVariant: ['tabular-nums'] },
  more: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
});
