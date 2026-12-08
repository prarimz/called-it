import { useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { TelegramLogo } from 'phosphor-react-native/src/icons/TelegramLogo';
import { WhatsappLogo } from 'phosphor-react-native/src/icons/WhatsappLogo';
import { XLogo } from 'phosphor-react-native/src/icons/XLogo';
import { Button, Screen, TopBar } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { NeedsAccount } from '@/components/NeedsAccount';
import { INVITE_BONUS, useReferrals } from '@/lib/referrals';
import { track } from '@/lib/telemetry';
import { usd } from '@/lib/format';
import { colors, fonts, space, oneLine } from '@/lib/theme';

const MESSAGE = 'I make calls on what happens next with Foresia. Join with my link:';

/** Invite friends, in the same shape as Profile: a big number, your link, a list of ways to share. */
function Invite() {
  const { link, joined, earned } = useReferrals();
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
        <Text style={s.caption}>Earned from invites</Text>
        <Text style={s.big}>{usd(earned, { cents: false })}</Text>
        <Text style={s.sub}>
          {count} {count === 1 ? 'friend' : 'friends'} joined · ${INVITE_BONUS} practice money each
        </Text>
      </View>

      <View style={{ gap: space.sm }}>
        <Text style={s.caption}>Your link</Text>
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={copied ? 'Invite link copied' : 'Copy invite link'} style={({ pressed }) => [s.field, pressed && { opacity: 0.8 }]}>
          <Text style={[s.fieldText, oneLine]} numberOfLines={1}>{link.replace(/^https?:\/\//, '')}</Text>
          <Text style={[s.copy, copied && { color: colors.gain }]} accessibilityLiveRegion="polite">{copied ? 'Copied' : 'Copy'}</Text>
        </Pressable>
      </View>

      <View style={s.list}>
        <Row label="Share on X" logo={<XLogo size={18} color={colors.ink} weight="bold" />} onPress={() => open('x', `https://x.com/intent/post?text=${text}&url=${url}`)} />
        <Row label="Telegram" logo={<TelegramLogo size={19} color={colors.ink} />} onPress={() => open('telegram', `https://t.me/share/url?url=${url}&text=${text}`)} divider />
        <Row label="WhatsApp" logo={<WhatsappLogo size={19} color={colors.ink} />} onPress={() => open('whatsapp', `https://wa.me/?text=${text}%20${url}`)} divider />
      </View>

      <Text style={s.fine}>Friends join through your link. You get ${INVITE_BONUS} practice money for each.</Text>
    </Screen>
  );
}

function Row({ label, logo, onPress, divider }: { label: string; logo: ReactNode; onPress: () => void; divider?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.row, divider && s.divider, pressed && { opacity: 0.6 }]}>
      <View style={s.logo}>{logo}</View>
      <Text style={s.rowLabel}>{label}</Text>
      <Icon name="chevron-right" size={14} color={colors.faint} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  big: { fontFamily: fonts.bodyBold, fontSize: 36, lineHeight: 42, letterSpacing: -1.2, color: colors.ink, fontVariant: ['tabular-nums'] },
  sub: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 52, paddingHorizontal: space.lg, borderRadius: 26, backgroundColor: colors.fill },
  fieldText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink },
  copy: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
  list: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  logo: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill },
  rowLabel: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  fine: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
});

export default function InviteScreen() {
  return (
    <NeedsAccount>
      <Invite />
    </NeedsAccount>
  );
}
