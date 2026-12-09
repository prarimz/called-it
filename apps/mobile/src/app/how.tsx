import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { RISK_PROFILE, RULES } from '@called-it/shared';
import { Button, Group, Row, Screen, TopBar } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { MAKER_SHARE_PCT } from '@/lib/rewards';
import { useStore } from '@/state/store';
import { colors, fonts, space, type } from '@/lib/theme';

/**
 * The whole product on one page, in plain words. Every number comes from the same
 * constants the app and the agent use, so this page can't drift from the rules.
 */
const SECTIONS: { title: string; lead: string; lines: string[] }[] = [
  {
    title: 'Make a call',
    lead: 'Say what you think will happen, like “gold beats the dollar this year”.',
    lines: [
      `Foresia turns it into ${RULES.minHoldings} to ${RULES.maxHoldings} holdings that do well if you’re right, never more than ${RULES.maxHoldingWeight}% in one.`,
      `You pick when it ends and the risk: Steady keeps about ${RISK_PROFILE.Steady.cashPct[0]}–${RISK_PROFILE.Steady.cashPct[1]}% in cash, Balanced about ${RISK_PROFILE.Balanced.cashPct[0]}%, Bold ${RISK_PROFILE.Bold.cashPct[1]}% or less.`,
      'You also say what would prove you wrong. That line stays on the call.',
    ],
  },
  {
    title: 'Called it, or missed',
    lead: 'A call is “called it” if it ends above what went in and beats the S&P 500 over the same time.',
    lines: [
      'Up but behind the S&P is a miss: you could have bought the market instead.',
      'Your record is every call you made. Backed calls don’t count toward it.',
    ],
  },
  {
    title: 'Back or doubt someone',
    lead: 'Back a call to own the same holdings, or doubt it to gain if it falls.',
    lines: [
      `The maker earns ${MAKER_SHARE_PCT}% a year of what backers put in.`,
      'A doubt can’t lose more than you put in.',
      'Double down puts more into a live call at today’s prices.',
    ],
  },
  {
    title: 'Your money',
    lead: 'Add money from your bank, a debit card, Apple Pay or a USDC wallet. It lands in your cash, ready to put into calls.',
    lines: ['Sell any time before a call ends; the money goes back to your cash.', 'Withdraw cash to your bank any time. It arrives in 1–2 business days.'],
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
          <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.ink }}>{sec.lead}</Text>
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

      {/* The agent has its own page; one row here instead of repeating it. */}
      <View style={{ gap: space.sm }}>
        <Text style={type.section} accessibilityRole="header">The agent</Text>
        <Group>
          <Row first onPress={() => router.push('/agent')} accessibilityLabel="What the agent can do">
            <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink }}>What the agent can do</Text>
            <Icon name="chevron-right" size={16} color={colors.faint} />
          </Row>
        </Group>
      </View>
    </Screen>
  );
}
