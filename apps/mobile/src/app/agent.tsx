import { StyleSheet, Text, View } from 'react-native';
import { AUTOPILOT_ACTIONS, DRIFT_PTS, QUIET_AFTER_DECLINE_MS, RULES } from '@called-it/shared';
import { Group, Screen, TopBar } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { colors, fonts, space, type, row as rowH } from '@/lib/theme';

/**
 * What the agent may and may not do. The "can" list mirrors AUTOPILOT_ACTIONS in the
 * rules engine (assertAutopilotAllowed throws for anything else), so this page and the
 * code can't drift apart.
 */
const CAN: Record<(typeof AUTOPILOT_ACTIONS)[number], string> = {
  rebalance: 'Trade inside your calls, within your guardrails',
  pause: 'Pause itself when something looks off',
  alert: 'Tell you about news and big moves',
};

const CANT = [
  'Withdraw or send money anywhere',
  'Move money between your calls',
  'Change your guardrails',
  `Put more than ${RULES.maxHoldingWeight}% in one holding`,
];

const DECIDES: { icon: IconName; text: string }[] = [
  { icon: 'clock', text: 'Checks each call every 30 minutes; reads its news once a day' },
  { icon: 'scale', text: `Rebalances when a holding is ${DRIFT_PTS}+ points off its target` },
  { icon: 'dollar', text: `Skips moves under ${RULES.minMovePct}%: not worth the fees` },
  { icon: 'hand', text: `Asks before moving more than ${RULES.askAboveMovePct}% of a call, unless you change it` },
  { icon: 'pause', text: `After a “not now”, waits ${Math.round(QUIET_AFTER_DECLINE_MS / 3_600_000)} hours before asking again` },
  { icon: 'calendar', text: `At most ${RULES.maxRebalancesPerWeek} trades a week, ${RULES.rebalanceCooldownHours} hours apart` },
  { icon: 'shield', text: `Pauses if a call falls ${RULES.dailyDrawdownPausePct}% in a day` },
];

export default function AgentPermissions() {
  return (
    <Screen>
      <TopBar title="The agent" />

      <List title="Can" items={AUTOPILOT_ACTIONS.map((a) => CAN[a])} yes />
      <List title="Can't" items={CANT} />

      <View style={{ gap: space.sm }}>
        <Text style={type.section} accessibilityRole="header">How it decides</Text>
        <Group>
          {DECIDES.map(({ icon, text }, i) => (
            <View key={text} style={[s.row, i > 0 && s.line]} accessible accessibilityLabel={text}>
              <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[s.mark, { backgroundColor: colors.fill }]}>
                <Icon name={icon} size={13} color={colors.ink} />
              </View>
              <Text style={s.text}>{text}</Text>
            </View>
          ))}
        </Group>
      </View>

      <Text style={s.fine}>Only you can take money out, and you confirm it each time.</Text>
    </Screen>
  );
}

function List({ title, items, yes }: { title: string; items: string[]; yes?: boolean }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section} accessibilityRole="header">{title === 'Can' ? 'What it can do' : 'What it can’t do'}</Text>
      <Group>
        {items.map((t, i) => (
          <View key={t} style={[s.row, i > 0 && s.line]} accessible accessibilityLabel={`${title}: ${t}`}>
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[s.mark, { backgroundColor: yes ? colors.accentSoft : colors.lossSoft }]}>
              <Icon name={yes ? 'check' : 'x'} size={12} color={yes ? colors.accent : colors.loss} strokeWidth={2.6} />
            </View>
            <Text style={s.text}>{t}</Text>
          </View>
        ))}
      </Group>
    </View>
  );
}

const s = StyleSheet.create({
  head: { ...type.label },
  list: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, ...rowH.compact },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  mark: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  fine: { ...type.small },
});
