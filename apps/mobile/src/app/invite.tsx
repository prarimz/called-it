import { useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { WhatsappLogo } from 'phosphor-react-native/src/icons/WhatsappLogo';
import { XLogo } from 'phosphor-react-native/src/icons/XLogo';
import { Button, Group, pressedRow, Screen, TopBar } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { inviteLabel } from '@/lib/site';
import { useStore } from '@/state/store';
import { INVITE_BONUS, useReferrals } from '@/lib/referrals';
import { track } from '@/lib/telemetry';
import { usd } from '@/lib/format';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

const MESSAGE = 'I make calls on what happens next with Foresia. Join with my link:';

/** Invite friends: what invites have earned, your link, and ways to share it. Opened from Settings. */
/** Telegram's own mark (a plane cut out of a disc), drawn like the X and WhatsApp logos beside it. */
function TelegramMark({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Circle cx="12" cy="12" r="10.5" fill={color} />
      <Path d="M5.9 11.7 L16.9 7.5 Q17.8 7.2 17.6 8.2 L15.8 16.6 Q15.6 17.4 14.8 17 L11.9 14.9 L10.5 16.3 Q10.1 16.6 10.1 16.1 L10.2 13.7 L15.2 9.2 L9 13 L6.1 12.4 Q5.4 12.2 5.9 11.7 Z" fill={colors.fill} />
    </Svg>
  );
}

function Invite() {
  const { link, joined, earned } = useReferrals();
  const { user } = useStore();
  const [copied, setCopied] = useState(false);
  if (!link) return null;
  const count = joined ?? 0;

  const copy = async () => {
    try {
      await (globalThis as { navigator?: Navigator }).navigator?.clipboard?.writeText(link);
      setCopied(true);
      track('invite_copy');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked; the link is on screen.
    }
  };
  const open = (name: string, url: string) => {
    track(`invite_${name}`);
    Linking.openURL(url).catch(() => {});
  };
  const share = async () => {
    track('invite_more');
    const nav = (globalThis as { navigator?: Navigator & { share?: (d: ShareData) => Promise<void> } }).navigator;
    if (Platform.OS === 'web' && nav?.share) {
      try {
        await nav.share({ title: 'Foresia', text: MESSAGE, url: link });
        return;
      } catch {
        // Cancelled: copy instead.
      }
    }
    void copy();
  };
  const text = encodeURIComponent(MESSAGE);
  const url = encodeURIComponent(link);

  return (
    <Screen footer={<Button label="Share invite" icon="share" onPress={share} />}>
      <TopBar title="Invite friends" />

      <View style={{ gap: 2 }}>
        <Text style={type.label}>Earned from invites</Text>
        <Text style={earned > 0 ? type.money : s.zero}>{usd(earned, { cents: false })}</Text>
        <Text style={[type.small, s.num]}>
          {count} {count === 1 ? 'friend' : 'friends'} joined · ${INVITE_BONUS} for each
        </Text>
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>Your link</Text>
        <Group style={{ paddingHorizontal: space.lg }}>
          <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={copied ? 'Invite link copied' : 'Copy invite link'} style={({ pressed }) => [s.row, pressed && s.pressed]}>
            <Text style={[s.rowLabel, oneLine]} numberOfLines={1}>{user ? inviteLabel(user.handle) : 'Your invite link'}</Text>
            <Text style={[s.copy, copied && { color: colors.gain }]} accessibilityLiveRegion="polite">{copied ? 'Copied' : 'Copy'}</Text>
          </Pressable>
        </Group>
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={type.section}>Share it</Text>
        <Group style={{ paddingHorizontal: space.lg }}>
          <Row label="Share on X" logo={<XLogo size={16} color={colors.ink} weight="bold" />} onPress={() => open('x', `https://x.com/intent/post?text=${text}&url=${url}`)} />
          <Row label="Telegram" logo={<TelegramMark size={17} color={colors.ink} />} onPress={() => open('telegram', `https://t.me/share/url?url=${url}&text=${text}`)} divider />
          <Row label="WhatsApp" logo={<WhatsappLogo size={17} color={colors.ink} />} onPress={() => open('whatsapp', `https://wa.me/?text=${text}%20${url}`)} divider />
        </Group>
        <Text style={type.small}>Friends join through your link. You get ${INVITE_BONUS} in cash for each friend who joins.</Text>
      </View>
    </Screen>
  );
}

function Row({ label, logo, onPress, divider }: { label: string; logo: ReactNode; onPress: () => void; divider?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => [s.row, divider && s.divider, pressed && s.pressed]}>
      <View style={s.logo}>{logo}</View>
      <Text style={s.rowLabel}>{label}</Text>
      <Icon name="chevron-right" size={16} color={colors.faint} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12, minHeight: 48 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  logo: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill },
  rowLabel: { flex: 1, minWidth: 0, fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  copy: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  num: { fontVariant: ['tabular-nums'] },
  /** Nothing earned yet: a quiet $0, not balance-sized. */
  zero: { fontFamily: fonts.headingSemi, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, color: colors.ink, fontVariant: ['tabular-nums'] },
  pressed: pressedRow,
});

export default function InviteScreen() {
  const gate = useRequireSignIn();
  return gate ?? <Invite />;
}
