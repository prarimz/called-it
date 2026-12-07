import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SectionLabel } from '@/components/ui';
import { INVITE_BONUS, useReferrals } from '@/lib/referrals';
import { usd } from '@/lib/format';
import { colors, fonts, space, type, oneLine } from '@/lib/theme';

const SLOP = { top: 12, bottom: 12, left: 8, right: 8 };

/** Profile: your invite link, copy and share, and what it's earned. */
export function Invite() {
  const { link, joined, earned } = useReferrals();
  const [copied, setCopied] = useState(false);
  if (!link) return null;

  const copy = async () => {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    try {
      await nav?.clipboard?.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked; the link is still visible.
    }
  };
  const shareX = () => {
    const text = 'I make calls on the world with practice money on Foresia. Join me';
    Linking.openURL(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`).catch(() => {});
  };
  const shown = link.replace(/^https?:\/\//, '');

  return (
    <View style={{ gap: space.xs }}>
      <SectionLabel
        right={
          <Pressable onPress={shareX} accessibilityRole="link" accessibilityLabel="Share your invite link on X" hitSlop={SLOP} style={({ pressed }) => pressed && s.pressed}>
            <Text style={s.link}>Share on X</Text>
          </Pressable>
        }
      >
        Invite friends
      </SectionLabel>
      <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={copied ? 'Invite link copied' : 'Copy invite link'} style={({ pressed }) => [s.row, pressed && s.pressed]}>
        <Text style={[s.url, oneLine]} numberOfLines={1}>{shown}</Text>
        <Text style={[s.link, copied && { color: colors.gain }]} accessibilityLiveRegion="polite">{copied ? 'Copied' : 'Copy'}</Text>
      </Pressable>
      <Text style={[type.small, s.num]}>
        {joined
          ? `${joined} ${joined === 1 ? 'friend' : 'friends'} joined · ${usd(earned, { cents: false })} practice money earned`
          : `$${INVITE_BONUS} practice money for each friend who joins`}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 13, minHeight: 48 },
  url: { flex: 1, minWidth: 0, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  link: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  num: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});
