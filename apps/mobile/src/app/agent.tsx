import { StyleSheet, Text, View } from 'react-native';
import { AUTOPILOT_ACTIONS, DRIFT_PTS, QUIET_AFTER_DECLINE_MS, RULES } from '@called-it/shared';
import { Screen, TopBar } from '@/components/ui';
import { Icon } from '@/components/Icon';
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

const DECIDES = [
  'Checks each call every 30 minutes; reads its news once a day',
  `Rebalances when a holding is ${DRIFT_PTS}+ points off its target`,
  `Skips moves under ${RULES.minMovePct}%: not worth the fees`,
  `Asks before moving more than ${RULES.askAboveMovePct}% of a call, unless you change it`,
  `After a “not now”, waits ${Math.round(QUIET_AFTER_DECLINE_MS / 3_600_000)} hours before asking again`,
  `At most ${RULES.maxRebalancesPerWeek} trades a week, ${RULES.rebalanceCooldownHours} hours apart`,
  `Pauses if a call falls ${RULES.dailyDrawdownPausePct}% in a day`,
];

export default function AgentPermissions() {
  return (
    <Screen>
      <TopBar />
      <Text style={type.h1} accessibilityRole="header">What the agent can do</Text>

      <List title="Can" items={AUTOPILOT_ACTIONS.map((a) => CAN[a])} yes />
      <List title="Can't" items={CANT} />

      <View style={{ gap: space.sm }}>
        <Text style={s.head} accessibilityRole="header">How it decides</Text>
        <View style={s.list}>
          {DECIDES.map((t, i) => (
            <View key={t} style={[s.row, i > 0 && s.line]} accessible accessibilityLabel={t}>
              <Text style={s.text}>{t}</Text>
            </View>
          ))}
        </View>
      </View>

      <Text style={s.fine}>Only you can take money out, and you confirm it each time.</Text>
    </Screen>
  );
}

function List({ title, items, yes }: { title: string; items: string[]; yes?: boolean }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={s.head} accessibilityRole="header">{title}</Text>
      <View style={s.list}>
        {items.map((t, i) => (
          <View key={t} style={[s.row, i > 0 && s.line]} accessible accessibilityLabel={`${title}: ${t}`}>
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[s.mark, { backgroundColor: yes ? colors.accentSoft : colors.lossSoft }]}>
              <Icon name={yes ? 'check' : 'x'} size={12} color={yes ? colors.accent : colors.loss} strokeWidth={2.6} />
            </View>
            <Text style={s.text}>{t}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { ...type.label },
  list: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...rowH.compact },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  mark: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink },
  fine: { ...type.small },
});
