import { useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { takeTitle } from '@/lib/themes';
import { guardrailSummary } from '@/components/Guardrails';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Screen, SectionLabel, Segmented, Stat, TabHeader, TextTabs, Toggle } from '@/components/ui';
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

function Profile() {
  const { user, cash, takes, signOut, setTakeAutopilot, quickCopyUsd, setQuickCopyUsd } = useStore();
  const [themeMode, , setThemeMode] = useThemeMode();
  const auth = useAuth();
  const [copied, setCopied] = useState(false);
  const { usdc } = useUsdcBalance(user?.wallet, { every: 30000 });
  if (!user) return null;

  const called = takes.filter((t) => t.status === 'called').length;
  const missed = takes.filter((t) => t.status === 'missed').length;
  const live = takes.filter((t) => t.status === 'live').length;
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
  const earned = takes.filter((t) => !t.copiedFromId).reduce((s, t) => s + takeEarnings(t), 0);

  return (
    <Screen tabBar>
      <TabHeader title="Profile" />

      <View style={s.who}>
        <Avatar name={user.handle} size={64} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={[s.name, oneLine]} numberOfLines={1}>{user.name}</Text>
          <Text style={[type.small, oneLine]} numberOfLines={1}>@{user.handle}{user.email ? ` · ${user.email}` : ''}</Text>
        </View>
      </View>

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

      {/* The balance lives on Home; Profile is your account and settings. */}

      {/* Your record sits right under the money: it's the point of the app. */}
      <View style={s.stats}>
        <Stat value={called + missed ? `${Math.round((called / (called + missed)) * 100)}%` : '—'} label="hit rate" />
        <Stat value={String(live)} label="live calls" />
        <Stat value={usd(earned, { cents: false })} label="est. earned" />
      </View>

      <View style={s.flat}>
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
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>Appearance</Text>
        <Segmented options={APPEARANCE} value={LABEL[themeMode]} onChange={(v) => setThemeMode(MODE[v])} />
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>One-tap backing</Text>
        <Text style={type.small}>{quickCopyUsd ? `Believe puts $${quickCopyUsd} in right away.` : 'Believe opens the call first.'}</Text>
        <TextTabs size={15} options={[0, 25, 50, 100].map((a) => ({ key: a, label: a ? `$${a}` : 'Off' }))} value={quickCopyUsd} onChange={setQuickCopyUsd} />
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
          <View style={s.flat}>
            {takes.map((t, i) => (
              <View key={t.id} style={i > 0 ? s.divider : undefined}>
                <Toggle label={takeTitle(t)} hint={guardrailSummary(t.autopilot)} value={t.autopilot.enabled} onChange={(enabled) => setTakeAutopilot(t.id, { ...t.autopilot, enabled })} />
              </View>
            ))}
          </View>
        </View>
      )}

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

export default function ProfileScreen() {
  return (
    <NeedsAccount>
      <Profile />
    </NeedsAccount>
  );
}
