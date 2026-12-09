import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Avatar, Group, Row } from './ui';
import { DayGroups } from './DayGroups';
import { ReadLabel } from './NewsRead';
import type { CallRead, Story } from '@/lib/newsReads';
import { STATUS_LABEL } from '@/lib/newsReads';
import { timeAgo } from '@/lib/mockActivity';
import { takeTitle } from '@/lib/themes';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

/**
 * Major stories: news that touches several calls at once, most money first.
 * Used on Explore (For you) and the News page.
 */
export function StoryRows({ stories, mine }: { stories: Story[]; mine?: Set<string> }) {
  if (!stories.length) return null;
  // A dot only helps when good and bad stories sit together; the meta line says which either way.
  const mixed = stories.some((st) => st.good) && stories.some((st) => !st.good);
  return (
    <Group>
      {stories.map((st, i) => {
        const yours = mine ? st.takeIds.filter((id) => mine.has(id)).length : 0;
        const where = `${st.good ? 'Good' : 'Bad'} for ${st.takeIds.length} ${st.takeIds.length === 1 ? 'call' : 'calls'}${yours ? `, ${yours} of yours` : ''}`;
        return (
          <Row key={st.key} first={i === 0} onPress={() => router.push(`/take/${st.takeIds[0]}`)} accessibilityLabel={`${st.headline}. ${where}`} style={{ alignItems: 'flex-start' }}>
            {mixed && (
              <View style={{ paddingTop: 7 }}>
                <View aria-hidden style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: st.good ? colors.gain : colors.loss }} />
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink }} numberOfLines={2}>{st.headline}</Text>
              <Text style={[type.meta, oneLine]} numberOfLines={1}>
                {st.source ? `${st.source} · ` : ''}{st.at ? `${timeAgo(st.at)} · ` : ''}{where}
              </Text>
            </View>
          </Row>
        );
      })}
    </Group>
  );
}

/** The agent's daily read on each call, newest first, under day labels. */
export function ReadRows({ reads, empty }: { reads: CallRead[]; empty: string }) {
  const items = [...reads].sort((a, b) => b.read.at.localeCompare(a.read.at));
  return (
    <DayGroups
      items={items}
      at={(r) => r.read.at}
      empty={<Text style={[type.small, { padding: space.lg }]}>{empty}</Text>}
      render={({ take, read }, first) => {
        const lead = read.signals[0];
        return (
          <Row key={take.id} first={first} onPress={() => router.push(`/take/${take.id}`)} accessibilityLabel={`${takeTitle(take)} by @${take.authorHandle}. ${STATUS_LABEL[read.status]}. ${read.summary}`} style={{ alignItems: 'flex-start' }}>
            <Avatar name={take.authorHandle} size={28} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Text style={[{ fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink, flexShrink: 1 }, oneLine]} numberOfLines={1}>{takeTitle(take)}</Text>
                <Text style={type.meta}>{timeAgo(read.at)}</Text>
              </View>
              <ReadLabel status={read.status} />
              <Text style={type.small} numberOfLines={2}>{read.summary}</Text>
              {lead && (
                <Text style={[type.meta, oneLine]} numberOfLines={1}>
                  <Text style={{ color: lead.good ? colors.gain : colors.loss }}>{lead.good ? '↑ ' : '↓ '}</Text>{lead.text}
                </Text>
              )}
            </View>
          </Row>
        );
      }}
    />
  );
}
