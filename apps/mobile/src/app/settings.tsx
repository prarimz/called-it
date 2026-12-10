import { useState } from 'react';
import Constants from 'expo-constants';
import type { Horizon, Risk } from '@called-it/shared';
import { NOTIFY_GROUPS, setPrefs, usePrefs } from '@/lib/prefs';
import { DEMO_CONTENT } from '@/lib/demo';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { takeTitle } from '@/lib/themes';
import { guardrailSummary } from '@/components/Guardrails';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Group, pressedRow, Screen, SectionLabel, Choices, Toggle, TopBar } from '@/components/ui';
import { useThemeMode, type ThemeMode } from '@/lib/themeMode';
import { Icon } from '@/components/Icon';
import { Invite } from '@/components/Invite';
import { useStore } from '@/state/store';
import { useAuth } from '@/lib/auth';
import { usd } from '@/lib/format';
import { usePortfolio } from '@/lib/usePortfolio';
import { colors, fonts, space, type, oneLine } from '@/lib/theme';
import { useUsdcBalance } from '@/lib/useUsdcBalance';

const SLOP = { top: 12, bottom: 12, left: 8, right: 8 };

/** Settings: money, account, appearance, the agent, invites and sign out. */
function Settings() {
  const { user, takes, signOut, startFresh, setTakeAutopilot, quickCopyUsd, setQuickCopyUsd } = useStore();
  const money = usePortfolio();
  // The agent runs on live calls you believe in; doubts and settled calls have nothing to manage.
  const managed = takes.filter((t) => t.status === 'live' && t.side !== 'short');
  const [themeMode, , setThemeMode] = useThemeMode();
  const auth = useAuth();
  const [copied, setCopied] = useState(false);
  const { usdc } = useUsdcBalance(user?.wallet, { every: 30000 });
  if (!user) return null;

  const copyAccount = async () => {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    try {
      await nav?.clipboard?.writeText(user.wallet ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked; the address is still visible.
    }
  };
  const prefs = usePrefs();

  return (
    <Screen>
      <TopBar title="Settings" />

      <Section title="Account">
        <Group style={{ paddingHorizontal: space.lg }}>
          <Row label="Name" value={user.name} onPress={() => router.push('/edit-profile')} />
          <Row label="Handle" value={`@${user.handle}`} divider onPress={() => router.push('/edit-profile')} />
          {user.email ? <Row label="Email" value={user.email} divider /> : null}
          {user.wallet ? (
            <Pressable onPress={copyAccount} accessibilityRole="button" accessibilityLabel={copied ? 'Account address copied' : 'Copy account address'} style={({ pressed }) => [s.row, s.divider, pressed && s.pressed]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.rowLabel}>Account{usdc !== null ? ` · ${usd(usdc, { cents: true })} USDC` : ''}</Text>
                <Text style={[s.caption, s.num]}>{user.wallet.slice(0, 6)}…{user.wallet.slice(-6)}</Text>
              </View>
              <Text style={[s.link, copied && { color: colors.gain }]} accessibilityLiveRegion="polite">{copied ? 'Copied' : 'Copy'}</Text>
            </Pressable>
          ) : user.privyId ? (
            <Row label="Account" value="Setting up…" divider />
          ) : null}
        </Group>
      </Section>

      <Section title="Money">
        <Group style={{ paddingHorizontal: space.lg }}>
          {/* The same numbers as Home and Portfolio. */}
          <Pressable onPress={() => router.push('/portfolio')} accessibilityRole="button" accessibilityLabel={`Balance ${usd(money.balance, { cents: true })}. Open portfolio`} style={({ pressed }) => [s.row, pressed && s.pressed]}>
            <Text style={s.rowLabel}>Balance</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Text style={s.rowValue}>{usd(money.balance, { cents: true })}</Text>
              <Icon name="chevron-right" size={16} color={colors.faint} />
            </View>
          </Pressable>
          <Row label="Cash" value={usd(money.cash, { cents: true })} divider />
          <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" style={({ pressed }) => [s.row, s.divider, pressed && s.pressed]}>
            <Text style={[s.rowLabel, { color: colors.accent, fontFamily: fonts.bodySemi }]}>Add money</Text>
            <Icon name="plus" size={16} color={colors.accent} strokeWidth={2.4} />
          </Pressable>
          <Pressable onPress={() => router.push('/withdraw')} accessibilityRole="button" style={({ pressed }) => [s.row, s.divider, pressed && s.pressed]}>
            <Text style={s.rowLabel}>Withdraw</Text>
            <Icon name="chevron-right" size={16} color={colors.faint} />
          </Pressable>
        </Group>
      </Section>

      <Section title="Appearance">
        <Group style={{ paddingHorizontal: space.lg }}>
          <View style={[s.row, { gap: space.md }]}>
            <Text style={s.rowLabel}>Theme</Text>
            <Choices label="Theme" options={APPEARANCE.map((a) => ({ key: a, label: a }))} value={LABEL[themeMode]} onChange={(v) => setThemeMode(MODE[v])} />
          </View>
        </Group>
      </Section>

      <Section title="One-tap backing" caption={quickCopyUsd ? `Back puts $${quickCopyUsd} in right away.` : 'Back opens the call first.'}>
        <Group style={{ paddingHorizontal: space.lg }}>
          <View style={[s.row, { gap: space.md }]}>
            <Text style={s.rowLabel}>Back puts in</Text>
            <Choices label="Back puts in" options={[0, 25, 50, 100].map((a) => ({ key: a, label: a ? `$${a}` : 'Off' }))} value={quickCopyUsd} onChange={setQuickCopyUsd} />
          </View>
        </Group>
      </Section>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>New calls</Text>
        <Text style={type.small}>Where a new call starts. You can change both on each call.</Text>
        <Group style={{ paddingHorizontal: space.lg }}>
          <View style={[s.row, { gap: space.md }]}>
            <Text style={s.rowLabel}>Ends in</Text>
            <Choices label="Ends in" options={HORIZONS} value={prefs.horizon} onChange={(horizon) => setPrefs({ horizon })} />
          </View>
          <View style={[s.row, s.divider, { gap: space.md }]}>
            <Text style={s.rowLabel}>Risk</Text>
            <Choices label="Risk" options={RISKS.map((r) => ({ key: r, label: r }))} value={prefs.risk} onChange={(risk) => setPrefs({ risk })} />
          </View>
        </Group>
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>Alerts</Text>
        <Text style={type.small}>What gets a notification and counts on the bell. Everything still shows in Activity. Saved on this device for now.</Text>
        <Group style={{ paddingHorizontal: space.lg }}>
          {NOTIFY_GROUPS.map((g, i) => (
            <View key={g.key} style={i > 0 ? s.divider : undefined}>
              <Toggle label={g.label} hint={g.hint} value={prefs.notify[g.key]} onChange={(on) => setPrefs({ notify: { ...prefs.notify, [g.key]: on } })} />
            </View>
          ))}
        </Group>
      </View>

      <Invite />

      {managed.length > 0 && (
        <View style={{ gap: space.xs }}>
          <SectionLabel
            right={
              <Pressable onPress={() => router.push('/agent')} accessibilityRole="link" hitSlop={SLOP} style={({ pressed }) => pressed && { opacity: 0.6 }}>
                <Text style={[s.link, { fontSize: 13 }]}>What it can do</Text>
              </Pressable>
            }
          >
            Agent
          </SectionLabel>
          <Group style={{ paddingHorizontal: space.lg }}>
            {managed.map((t, i) => (
              <View key={t.id} style={i > 0 ? s.divider : undefined}>
                <Toggle label={takeTitle(t)} hint={guardrailSummary(t.autopilot)} value={t.autopilot.enabled} onChange={(enabled) => setTakeAutopilot(t.id, { ...t.autopilot, enabled })} />
              </View>
            ))}
          </Group>
        </View>
      )}

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>Learn</Text>
        <Group style={{ paddingHorizontal: space.lg }}>
          <Pressable onPress={() => router.push('/how')} accessibilityRole="link" style={({ pressed }) => [s.row, pressed && s.pressed]}>
            <Text style={s.rowLabel}>How Foresia works</Text>
            <Icon name="chevron-right" size={16} color={colors.faint} />
          </Pressable>
          <Pressable onPress={() => router.push('/agent')} accessibilityRole="link" style={({ pressed }) => [s.row, s.divider, pressed && s.pressed]}>
            <Text style={s.rowLabel}>What the agent can do</Text>
            <Icon name="chevron-right" size={16} color={colors.faint} />
          </Pressable>
        </Group>
      </View>

      {/* Preview builds only: see the app as a brand-new account. */}
      {DEMO_CONTENT && !user.privyId && (
        <Section title="Preview" caption="This preview signs you in to a sample account. Start fresh to see the app as a new user.">
          <Group>
            <Pressable onPress={() => { startFresh(); router.replace('/home'); }} accessibilityRole="button" style={({ pressed }) => [s.row, { paddingHorizontal: space.lg }, pressed && { backgroundColor: colors.fill }]}>
              <Text style={s.rowLabel}>Start fresh</Text>
              <Icon name="chevron-right" size={16} color={colors.faint} />
            </Pressable>
          </Group>
        </Section>
      )}

      <Group>
        <Pressable onPress={async () => { await auth.logout(); signOut(); router.replace('/'); }} accessibilityRole="button" style={({ pressed }) => [s.row, { justifyContent: 'center' }, pressed && { backgroundColor: colors.fill }]}>
          <Text style={[type.body, { color: colors.loss, fontFamily: fonts.bodySemi }]}>Sign out</Text>
        </Pressable>
      </Group>
      <Text style={[type.meta, { textAlign: 'center', color: colors.faint }]}>Foresia {VERSION}{DEMO_CONTENT ? ' · preview with sample content' : ''}</Text>
    </Screen>
  );
}

/** A titled section: the heading, an optional line under it, then its group. */
function Section({ title, caption, children }: { title: string; caption?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section}>{title}</Text>
      {caption ? <Text style={type.small}>{caption}</Text> : null}
      {children}
    </View>
  );
}

function Row({ label, value, divider, onPress }: { label: string; value: string; divider?: boolean; onPress?: () => void }) {
  const body = (
    <>
      <Text style={[s.rowLabel, oneLine]} numberOfLines={1}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 }}>
        <Text style={[s.rowValue, oneLine]} numberOfLines={1}>{value}</Text>
        {onPress && <Icon name="chevron-right" size={16} color={colors.faint} />}
      </View>
    </>
  );
  if (!onPress) return <View style={[s.row, divider && s.divider]}>{body}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${value}. Edit profile`} style={({ pressed }) => [s.row, divider && s.divider, pressed && s.pressed]}>{body}</Pressable>;
}

const HORIZONS: { key: Horizon; label: string }[] = [
  { key: '3mo', label: '3M' },
  { key: '6mo', label: '6M' },
  { key: '1yr', label: '1Y' },
  { key: '2yr', label: '2Y' },
];
const RISKS: Risk[] = ['Steady', 'Balanced', 'Bold'];
const VERSION = (Constants.expoConfig?.version as string | undefined) ?? '';

const APPEARANCE = ['System', 'Light', 'Dark'] as const;
const MODE: Record<(typeof APPEARANCE)[number], ThemeMode> = { System: 'system', Light: 'light', Dark: 'dark' };
const LABEL: Record<ThemeMode, (typeof APPEARANCE)[number]> = { system: 'System', light: 'Light', dark: 'Dark' };

const s = StyleSheet.create({
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 },
  rowLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  rowValue: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  link: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  pressed: pressedRow,
  num: { fontVariant: ['tabular-nums'] },
});

export default function SettingsScreen() {
  const gate = useRequireSignIn();
  return gate ?? <Settings />;
}
