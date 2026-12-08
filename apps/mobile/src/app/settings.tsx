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
import { Group, Screen, SectionLabel, Segmented, TextTabs, Toggle, TopBar } from '@/components/ui';
import { useThemeMode, type ThemeMode } from '@/lib/themeMode';
import { Icon } from '@/components/Icon';
import { Invite } from '@/components/Invite';
import { useStore } from '@/state/store';
import { useAuth } from '@/lib/auth';
import { usd } from '@/lib/format';
import { takeEarnings } from '@/lib/rewards';
import { colors, fonts, space, type, oneLine } from '@/lib/theme';
import { useUsdcBalance } from '@/lib/useUsdcBalance';

const SLOP = { top: 12, bottom: 12, left: 8, right: 8 };

/** Settings: money, account, appearance, the agent, invites and sign out. */
function Settings() {
  const { user, cash, takes, signOut, setTakeAutopilot, quickCopyUsd, setQuickCopyUsd } = useStore();
  const [themeMode, , setThemeMode] = useThemeMode();
  const auth = useAuth();
  const [copied, setCopied] = useState(false);
  const { usdc } = useUsdcBalance(user?.wallet, { every: 30000 });
  if (!user) return null;

  const invested = takes.reduce((s, t) => s + t.investedUsd, 0);
  const worth = takes.reduce((s, t) => s + t.valueUsd, 0);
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
  const earned = takes.filter((t) => !t.copiedFromId).reduce((s, t) => s + takeEarnings(t), 0);

  return (
    <Screen>
      <TopBar title="Settings" />

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>Account</Text>
        <Text style={type.small}>{user.name} · @{user.handle}{user.email ? ` · ${user.email}` : ''}</Text>
      </View>

      <Text style={type.section}>Money</Text>

      {user.wallet ? (
        <Pressable onPress={copyAccount} accessibilityRole="button" accessibilityLabel={copied ? 'Account address copied' : 'Copy account address'} style={({ pressed }) => [s.account, pressed && s.pressed]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.caption, oneLine]} numberOfLines={1}>Your account{usdc !== null ? ` · ${usd(usdc, { cents: true })} USDC` : ''}</Text>
            <Text style={s.address}>{user.wallet.slice(0, 6)}…{user.wallet.slice(-6)}</Text>
          </View>
          <Text style={[s.link, copied && { color: colors.gain }]} accessibilityLiveRegion="polite">{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
      ) : null}
      {user.wallet ? (
        <Pressable onPress={() => router.push('/add-money?method=usdc')} accessibilityRole="button" hitSlop={SLOP} style={({ pressed }) => [{ alignSelf: 'flex-start', marginTop: -space.sm }, pressed && s.pressed]}>
          <Text style={s.link}>Add USDC</Text>
        </Pressable>
      ) : user.privyId ? (
        <Text style={type.small}>Setting up your account…</Text>
      ) : null}

      <Group style={{ paddingHorizontal: space.lg }}>
        {/* Cash always (everyone starts with the practice grant); the rest once there's something in it. */}
        <Row label="Cash to invest" value={usd(cash, { cents: true })} />
        {invested > 0 || earned > 0 ? (
          <>
            <Row label="In calls" value={usd(worth, { cents: true })} divider />
            <Row label="Estimated earned from backers" value={usd(earned, { cents: true })} divider />
          </>
        ) : null}
        <Pressable onPress={() => router.push('/add-money')} accessibilityRole="button" style={({ pressed }) => [s.row, s.divider, pressed && s.pressed]}>
          <Text style={[s.link, { fontSize: 15 }]}>Add money</Text>
          <Icon name="chevron-right" size={16} color={colors.accent} />
        </Pressable>
      </Group>


      <View style={{ gap: space.sm }}>
        <Text style={type.section}>Appearance</Text>
        <Segmented options={APPEARANCE} value={LABEL[themeMode]} onChange={(v) => setThemeMode(MODE[v])} />
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>One-tap backing</Text>
        <Text style={type.small}>{quickCopyUsd ? `Believe puts $${quickCopyUsd} in right away.` : 'Believe opens the call first.'}</Text>
        <TextTabs size={15} options={[0, 25, 50, 100].map((a) => ({ key: a, label: a ? `$${a}` : 'Off' }))} value={quickCopyUsd} onChange={setQuickCopyUsd} />
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>New calls</Text>
        <Text style={type.small}>Where a new call starts. You can change both on each call.</Text>
        <Group style={{ paddingHorizontal: space.lg }}>
          <View style={[s.row, { gap: space.md }]}>
            <Text style={s.rowLabel}>Ends in</Text>
            <TextTabs size={15} options={HORIZONS} value={prefs.horizon} onChange={(horizon) => setPrefs({ horizon })} />
          </View>
          <View style={[s.row, s.divider, { gap: space.md }]}>
            <Text style={s.rowLabel}>Risk</Text>
            <TextTabs size={15} options={RISKS.map((r) => ({ key: r, label: r }))} value={prefs.risk} onChange={(risk) => setPrefs({ risk })} />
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

      {takes.length > 0 && (
        <View style={{ gap: space.xs }}>
          <SectionLabel
            right={
              <Pressable onPress={() => router.push('/agent')} accessibilityRole="link" hitSlop={SLOP} style={({ pressed }) => pressed && s.pressed}>
                <Text style={[s.link, { fontSize: 13 }]}>What it can do</Text>
              </Pressable>
            }
          >
            Agent
          </SectionLabel>
          <Group style={{ paddingHorizontal: space.lg }}>
            {takes.map((t, i) => (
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
        <Text style={type.meta}>Foresia {VERSION}{DEMO_CONTENT ? ' · preview with sample content' : ''}</Text>
      </View>

      <Pressable onPress={async () => { await auth.logout(); signOut(); router.replace('/'); }} accessibilityRole="button" hitSlop={SLOP} style={({ pressed }) => [{ alignSelf: 'flex-start' }, pressed && s.pressed]}>
        <Text style={[type.body, { color: colors.loss, fontFamily: fonts.bodySemi }]}>Sign out</Text>
      </Pressable>
    </Screen>
  );
}

function Row({ label, value, divider }: { label: string; value: string; divider?: boolean }) {
  return (
    <View style={[s.row, divider && s.divider]}>
      <Text style={[s.rowLabel, oneLine]} numberOfLines={1}>{label}</Text>
      <Text style={[s.rowValue, oneLine]} numberOfLines={1}>{value}</Text>
    </View>
  );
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
  account: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 12, minHeight: 56 },
  address: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'], marginTop: 2 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontFamily: fonts.headingSemi, fontSize: 22, letterSpacing: -0.3, color: colors.ink },
  flat: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 },
  rowLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  rowValue: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  stats: { flexDirection: 'row', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  link: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  pressed: { opacity: 0.6 },
});

export default function SettingsScreen() {
  const gate = useRequireSignIn();
  return gate ?? <Settings />;
}
