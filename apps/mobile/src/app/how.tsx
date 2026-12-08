import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { DRIFT_PTS, QUIET_AFTER_DECLINE_MS, RISK_PROFILE, RULES } from '@called-it/shared';
import { Button, Group, Screen, TopBar } from '@/components/ui';
import { MAKER_SHARE_PCT } from '@/lib/rewards';
import { PRACTICE_GRANT_USD, useStore } from '@/state/store';
import { colors, fonts, space, type } from '@/lib/theme';

const HOURS = Math.round(QUIET_AFTER_DECLINE_MS / 3_600_000);

/**
 * The whole product on one page, in plain words. Every number comes from the same
 * constants the app and the agent use, so this page can't drift from the rules.
 */
const SECTIONS: { title: string; lines: string[] }[] = [
  {
    title: 'Make a call',
    lines: [
      'Say what you think will happen, like “gold beats the dollar this year”.',
      `Foresia turns it into a portfolio of ${RULES.minHoldings} to ${RULES.maxHoldings} holdings that do well if you’re right, never more than ${RULES.maxHoldingWeight}% in one.`,
      `You pick when it ends and how much risk. Steady keeps about ${RISK_PROFILE.Steady.cashPct[0]}–${RISK_PROFILE.Steady.cashPct[1]}% in cash; Bold keeps little or none.`,
      'You also say what would prove you wrong. That line stays on the call.',
    ],
  },
  {
    title: 'Called it, or missed',
    lines: [
      'When a call ends, it’s “called it” if it ended above what went in and beat the S&P 500 over the same time.',
      'Up but behind the S&P counts as a miss: you could have bought the market instead.',
      'Your record is every call you made, called and missed. Backed calls don’t count toward it.',
    ],
  },
  {
    title: 'Back or doubt someone',
    lines: [
      'Back a call to own the same portfolio. The agent keeps your copy in step with the maker’s.',
      `The maker earns ${MAKER_SHARE_PCT}% a year of what backers put in.`,
      'Doubt a call to gain if it falls. You can’t lose more than you put in.',
      'Double down puts more into a live call at today’s prices.',
    ],
  },
  {
    title: 'The agent',
    lines: [
      'Checks every call every 30 minutes, and reads the news on each one once a day.',
      `Rebalances when a holding drifts more than ${DRIFT_PTS} points from its target. It skips moves under ${RULES.minMovePct}%, they aren’t worth the fees.`,
      `Asks before moving more than ${RULES.askAboveMovePct}% of a call (you can change that). If you say not now, it waits ${HOURS} hours before asking again.`,
      `At most ${RULES.maxRebalancesPerWeek} trades a week per call, and it pauses if a call falls ${RULES.dailyDrawdownPausePct}% in a day.`,
      'It can’t take money out, move money between calls, or change your guardrails.',
    ],
  },
  {
    title: 'Your money',
    lines: [
      `Every account starts with $${PRACTICE_GRANT_USD.toLocaleString('en-US')} to invest in calls.`,
      'Sell any time before a call ends. Only you can take money out, and you confirm it each time.',
    ],
  },
];

export default function How() {
  const { resetDraft } = useStore();
  return (
    <Screen footer={<Button label="Make a call" onPress={() => { resetDraft(); router.push('/take/new'); }} />}>
      <TopBar title="How Foresia works" />
      {SECTIONS.map((sec) => (
        <View key={sec.title} style={{ gap: space.sm }}>
          <Text style={type.section} accessibilityRole="header">{sec.title}</Text>
          <Group style={{ padding: space.lg, gap: space.md }}>
            {sec.lines.map((l) => (
              <View key={l} style={{ flexDirection: 'row', gap: space.md }}>
                <View aria-hidden style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent, marginTop: 9 }} />
                <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink }}>{l}</Text>
              </View>
            ))}
          </Group>
        </View>
      ))}
    </Screen>
  );
}
