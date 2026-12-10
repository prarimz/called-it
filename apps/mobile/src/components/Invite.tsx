import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Group } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { INVITE_BONUS, useReferrals } from '@/lib/referrals';
import { track } from '@/lib/telemetry';
import { usd } from '@/lib/format';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';
import { inviteLabel } from '@/lib/site';
import { useStore } from '@/state/store';

/** Settings: your invite link to copy, a way into the Invite friends screen, and what it's earned. */
export function Invite() {
  const { link, joined, earned } = useReferrals();
  const { user } = useStore();
  const [copied, setCopied] = useState(false);
  if (!link) return null;

  const copy = async () => {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    try {
      await nav?.clipboard?.writeText(link);
      setCopied(true);
      track('invite_copy');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked; the link is still visible.
    }
  };

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section}>Invite friends</Text>
      <Group style={{ paddingHorizontal: space.lg }}>
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={copied ? 'Invite link copied' : 'Copy invite link'} style={({ pressed }) => [s.row, pressed && s.pressed]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.label}>Your invite link</Text>
            <Text style={[type.meta, oneLine]} numberOfLines={1}>{user ? inviteLabel(user.handle) : 'Copy it to share'}</Text>
          </View>
          <Text style={[s.link, copied && { color: colors.gain }]} accessibilityLiveRegion="polite">{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/invite')} accessibilityRole="link" style={({ pressed }) => [s.row, s.divider, pressed && s.pressed]}>
          <Text style={[s.label, { flex: 1 }]}>Share your invite</Text>
          <Icon name="chevron-right" size={16} color={colors.faint} />
        </Pressable>
      </Group>
      <Text style={[type.meta, s.num]}>
        {joined
          ? `${joined} ${joined === 1 ? 'friend' : 'friends'} joined · ${usd(earned, { cents: false })} earned`
          : `$${INVITE_BONUS} for each friend who joins`}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12, minHeight: 48 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  label: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  link: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  num: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});
