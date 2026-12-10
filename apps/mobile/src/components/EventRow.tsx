import { router } from 'expo-router';
import { holdingName } from '@/lib/assetInfo';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { REASON_TEXT, RULES, moveSize, type Holding, type Take, type TakeEvent } from '@called-it/shared';
import { Button, Group } from './ui';
import { Sheet } from './Sheet';
import { Icon, type IconName } from './Icon';
import { eventText } from '@/lib/alerts';
import { proposalFor, timeAgo } from '@/lib/mockActivity';
import { takeTitle } from '@/lib/themes';
import { tradeLegs } from '@/lib/perf';
import { colors, fonts, oneLine, space, type, row as rowH } from '@/lib/theme';

const nameOf = holdingName;

export const EVENT_LOOK: Record<string, { icon: IconName; tone?: 'gain' | 'loss' }> = {
  'take.created': { icon: 'flag' },
  'take.invested': { icon: 'dollar' },
  'rebalance.executed': { icon: 'move' },
  'rebalance.approval_requested': { icon: 'clock' },
  'take.challenged': { icon: 'flag', tone: 'loss' },
  'rebalance.approved': { icon: 'check' },
  'rebalance.declined': { icon: 'close' },
  'guard.take_profit': { icon: 'flag', tone: 'gain' },
  'guard.gain_lock': { icon: 'shield', tone: 'gain' },
  'guard.stop_loss': { icon: 'trend-down', tone: 'loss' },
  'guard.hard_stop': { icon: 'trend-down', tone: 'loss' },
  default: { icon: 'activity' },
};

/**
 * The one way a timeline row leads: a 30 px circle holding a 16 px outline icon, so every
 * row's left edge lines up (people rows use a 30 px avatar). Quiet fill, or the gain / loss
 * tint for a result.
 */
export function EventIcon({ icon, tone }: { icon: IconName; tone?: 'gain' | 'loss' }) {
  const bg = tone === 'gain' ? colors.gainSoft : tone === 'loss' ? colors.lossSoft : colors.fill;
  const fg = tone === 'gain' ? colors.gain : tone === 'loss' ? colors.loss : colors.ink;
  return <View style={[s.dot, { backgroundColor: bg }]}><Icon name={icon} size={16} color={fg} /></View>;
}

/** Events worth opening a detail sheet for: the agent's own doings. */
export const hasDetail = (e: TakeEvent) => e.type !== 'take.created' && e.type !== 'take.invested' && e.type !== 'take.copied';

/** One event in a timeline: icon, what happened, why, which call, when. Activity and a call's History. */
export function EventRow({ e, take, first, text, showCall = true, onPress }: { e: TakeEvent; take?: Take; first?: boolean; text?: string; showCall?: boolean; onPress?: () => void }) {
  const look = EVENT_LOOK[e.type] ?? EVENT_LOOK.default;
  // News gets a short title and its headline underneath, so every row stays one line.
  const news = e.type === 'take.challenged' && !text;
  const line = news ? 'News against your call' : text ?? eventText(e, nameOf, take);
  const sub = [news ? e.headline.charAt(0).toUpperCase() + e.headline.slice(1) : null, take && showCall ? takeTitle(take) : null].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${line}${sub ? `, ${sub}` : ''}, ${timeAgo(e.at)}`}
      style={({ pressed }) => [s.row, !first && s.divider, pressed && { backgroundColor: colors.fill }]}
    >
      <EventIcon icon={look.icon} tone={look.tone} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { fontSize: 14, lineHeight: 20 }]} numberOfLines={2}>{line}</Text>
        {sub ? <Text style={[type.small, oneLine]} numberOfLines={1}>{sub}</Text> : null}
      </View>
      <Text style={[type.small, s.meta, oneLine]}>{timeAgo(e.at)}</Text>
    </Pressable>
  );
}

function weightsOf(e: TakeEvent, take?: Take): { from: Holding[]; to: Holding[] } | null {
  if (e.type === 'rebalance.executed' && e.from) return { from: e.from, to: e.to };
  if (e.type === 'rebalance.proposed') return { from: e.from, to: e.to };
  if (e.type === 'rebalance.approval_requested' && take) return { from: e.from ?? take.portfolio.holdings, to: e.to ?? proposalFor(take) };
  return null;
}

/** Which guardrail applied, in plain words. */
function guardrailLine(e: TakeEvent, take?: Take): string | null {
  const limit = take?.autopilot.maxMovePct ?? RULES.askAboveMovePct;
  const w = weightsOf(e, take);
  if (e.type === 'rebalance.executed' && w) {
    const m = moveSize(w.from, w.to);
    return take?.autopilot.askEveryChange ? 'You approved this change.' : m <= limit ? `It moved ${m.toFixed(0)}%, under your ${limit}% limit, so it didn’t need to ask.` : 'You approved this change.';
  }
  if (e.type === 'rebalance.approval_requested') return take?.autopilot.askEveryChange ? 'You asked it to check with you before every change.' : `It’s over your ${limit}% limit, so it asks first.`;
  if (e.type === 'rebalance.blocked') return `A safety rule said no: ${REASON_TEXT[e.violations[0]?.code] ?? 'a rule tripped'}.`;
  if (e.type.startsWith('guard.')) return 'The agent never sells without you. Sell from the call if you want out.';
  if (e.type === 'autopilot.paused' && e.reason) return `Rule: ${REASON_TEXT[e.reason]}.`;
  return null;
}

/** What happened, why, before → after, the guardrail that applied, and a way to the call. */
export function EventSheet({ e, take, onClose, onCall = true }: { e: TakeEvent | null; take?: Take; onClose: () => void; onCall?: boolean }) {
  if (!e) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const w = weightsOf(e, take);
  const why = 'why' in e && e.why ? e.why : null;
  const changes = w
    ? [...new Set([...w.from, ...w.to].map((h) => h.assetId))]
        .map((id) => ({ id, from: w.from.find((h) => h.assetId === id)?.weight ?? 0, to: w.to.find((h) => h.assetId === id)?.weight ?? 0 }))
        .filter((c) => c.from !== c.to)
    : [];
  const rule = guardrailLine(e, take);
  const who = e.type.startsWith('rebalance') || e.type.startsWith('guard') || e.type.startsWith('autopilot') || e.type === 'take.challenged' ? 'Agent' : 'You';
  return (
    <Sheet visible onClose={onClose} label="Event details">
      <Text style={[type.meta, oneLine]} numberOfLines={1}>{who} · {timeAgo(e.at)} ago{take ? ` · ${takeTitle(take)}` : ''}</Text>
      <Text style={type.h2} accessibilityRole="header">{eventText(e, nameOf, take)}</Text>
      {e.type === 'take.challenged' ? (
        <Group style={{ padding: space.lg, gap: 4 }}>
          <Text style={[type.body, { fontFamily: fonts.bodySemi }]}>{e.headline}</Text>
          {e.source ? <Text style={type.meta}>{e.source}</Text> : null}
        </Group>
      ) : null}
      {why ? <Text style={[type.small, { color: colors.ink }]}>{why}</Text> : null}
      {changes.length > 0 && (
        <Group style={{ paddingHorizontal: space.lg, paddingVertical: space.xs }}>
          {changes.map((c, i) => (
            <View key={c.id} style={[s.change, i > 0 && s.divider]} accessible accessibilityLabel={`${nameOf(c.id)}, ${c.from}% to ${c.to}%`}>
              <Text style={[type.body, oneLine, { flex: 1, fontSize: 14 }]} numberOfLines={1}>{nameOf(c.id)}</Text>
              <Text style={[type.small, s.pct]}>{c.from}%</Text>
              <Icon name="arrow-right" size={14} color={colors.faint} />
              <Text style={[type.h3, s.pct, { fontSize: 14 }]}>{c.to}%</Text>
            </View>
          ))}
        </Group>
      )}
      {take && changes.length > 1 && e.type === 'rebalance.executed' ? <Text style={type.meta}>{tradeLegs(take, changes, Date.parse(e.at))}</Text> : null}
      {rule ? <Text style={type.small}>{rule}</Text> : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label="Close" variant="secondary" onPress={onClose} style={{ flex: 1, height: 46 }} />
        {take && onCall ? <Button label="Open the call" onPress={() => { onClose(); router.push(`/take/${take.id}`); }} style={{ flex: 1, height: 46 }} /> : null}
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: space.lg, ...rowH.twoLine },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  meta: { fontSize: 12, lineHeight: 20, fontVariant: ['tabular-nums'] },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40 },
  pct: { minWidth: 36, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
