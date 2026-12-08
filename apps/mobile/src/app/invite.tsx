import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { TelegramLogo } from 'phosphor-react-native/src/icons/TelegramLogo';
import { WhatsappLogo } from 'phosphor-react-native/src/icons/WhatsappLogo';
import { XLogo } from 'phosphor-react-native/src/icons/XLogo';
import { ShareNetwork } from 'phosphor-react-native/src/icons/ShareNetwork';
import { Copy } from 'phosphor-react-native/src/icons/Copy';
import { Check } from 'phosphor-react-native/src/icons/Check';
import { Screen, TopBar } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { BrandMark } from '@/components/Brand';
import { NeedsAccount } from '@/components/NeedsAccount';
import { INVITE_BONUS, useReferrals } from '@/lib/referrals';
import { track } from '@/lib/telemetry';
import { usd } from '@/lib/format';
import { colors, fonts, space, oneLine } from '@/lib/theme';

const MESSAGE = 'I make calls on what happens next with Foresia. Join with my link and start with practice money:';

/** Invite friends: what you've earned, your link, one-tap sharing, and how it works. */
function Invite() {
  const { link, joined, earned } = useReferrals();
  const [copied, setCopied] = useState(false);
  if (!link) return null;
  const shown = link.replace(/^https?:\/\//, '');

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
  const more = async () => {
    track('invite_more');
    const nav = (globalThis as { navigator?: Navigator & { share?: (d: ShareData) => Promise<void> } }).navigator;
    if (Platform.OS === 'web' && nav?.share) {
      try {
        await nav.share({ title: 'Foresia', text: MESSAGE, url: link });
        return;
      } catch {
        // Cancelled: fall through to copying.
      }
    }
    void copy();
  };
  const text = encodeURIComponent(MESSAGE);
  const url = encodeURIComponent(link);

  return (
    <Screen>
      <TopBar title="Invite friends" />

      <Text style={s.headline} accessibilityRole="header">Earn ${INVITE_BONUS} for each friend who joins</Text>

      {/* What you've earned so far. */}
      <View style={s.stats}>
        <View style={s.statsTop}>
          <View style={{ gap: 6 }}>
            <Text style={s.statLabel}>Earned</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Text style={s.statBig}>{usd(earned, { cents: false })}</Text>
              <View style={s.coin}><BrandMark size={13} color="#FFFFFF" small /></View>
            </View>
          </View>
          <View style={{ gap: 6, alignItems: 'flex-end' }}>
            <Text style={s.statLabel}>Friends joined</Text>
            <Text style={s.statBig}>{joined ?? 0}</Text>
          </View>
        </View>
        <View style={s.statsBottom}>
          <Text style={[s.statNote, oneLine]} numberOfLines={1}>Practice money</Text>
          <Pressable onPress={more} accessibilityRole="button" style={({ pressed }) => [s.shareBtn, pressed && { transform: [{ scale: 0.97 }] }]}>
            <Text style={s.shareBtnText}>Share</Text>
          </Pressable>
        </View>
      </View>

      {/* Your link. */}
      <View style={{ gap: space.sm }}>
        <Text style={s.section}>Your invite link</Text>
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={copied ? 'Invite link copied' : 'Copy invite link'} style={s.field}>
          <Text style={[s.fieldText, oneLine]} numberOfLines={1}>{shown}</Text>
          <View style={s.copyBtn}>
            {copied ? <Check size={18} color={colors.gain} weight="bold" /> : <Copy size={18} color={colors.ink} />}
          </View>
        </Pressable>
      </View>

      {/* One tap to each app. */}
      <View style={{ gap: space.md }}>
        <Text style={s.section}>Invite via</Text>
        <View style={s.socials}>
          <Social label="Telegram" onPress={() => open('telegram', `https://t.me/share/url?url=${url}&text=${text}`)}>
            <View style={[s.brandCircle, { backgroundColor: '#2AABEE' }]}><TelegramLogo size={20} color="#FFFFFF" weight="fill" /></View>
          </Social>
          <Social label="X" onPress={() => open('x', `https://x.com/intent/post?text=${text}&url=${url}`)}>
            <View style={[s.brandCircle, { backgroundColor: colors.ink }]}><XLogo size={18} color={colors.white} weight="bold" /></View>
          </Social>
          <Social label="WhatsApp" onPress={() => open('whatsapp', `https://wa.me/?text=${text}%20${url}`)}>
            <View style={[s.brandCircle, { backgroundColor: '#25D366' }]}><WhatsappLogo size={21} color="#FFFFFF" weight="fill" /></View>
          </Social>
          <Social label="More" onPress={more}>
            <ShareNetwork size={22} color={colors.ink} weight="fill" />
          </Social>
        </View>
      </View>

      {/* How it works. */}
      <View style={{ gap: space.md }}>
        <Text style={s.section}>How it works</Text>
        <Step icon="share" title="Share your link" text="Send it to a friend, post it, or drop it in a group chat." />
        <Step icon="users" title="They join and make a call" text="Your friend signs up through your link." />
        <Step icon="dollar" title={`You get $${INVITE_BONUS}`} text="Practice money lands in your balance for every friend who joins." />
      </View>
    </Screen>
  );
}

function Social({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Invite via ${label}`} style={({ pressed }) => [s.social, pressed && { transform: [{ scale: 0.95 }] }]}>
      <View style={s.socialTile}>{children}</View>
      <Text style={s.socialLabel}>{label}</Text>
    </Pressable>
  );
}

function Step({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={s.step}>
      <View style={s.stepTile}><Icon name={icon} size={20} color={colors.accent} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={s.stepTitle}>{title}</Text>
        <Text style={s.stepText}>{text}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  headline: { fontFamily: fonts.bodyBold, fontSize: 30, lineHeight: 35, letterSpacing: -0.8, color: colors.ink },
  stats: { backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.line, boxShadow: '0 8px 24px rgba(16,24,40,0.06)' } as object,
  statsTop: { flexDirection: 'row', justifyContent: 'space-between', padding: space.lg, paddingBottom: space.md },
  statLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  statBig: { fontFamily: fonts.bodyBold, fontSize: 34, letterSpacing: -1, color: colors.ink, fontVariant: ['tabular-nums'] },
  coin: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandBright },
  statsBottom: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line },
  statNote: { flex: 1, fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  shareBtn: { height: 40, paddingHorizontal: 20, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  shareBtnText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.white },
  section: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.muted },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 56, paddingLeft: space.lg, paddingRight: 6, borderRadius: 28, backgroundColor: colors.fill },
  fieldText: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  copyBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, boxShadow: '0 1px 3px rgba(16,24,40,0.10)' } as object,
  socials: { flexDirection: 'row', justifyContent: 'space-between' },
  social: { alignItems: 'center', gap: space.sm, width: 76 },
  socialTile: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, boxShadow: '0 4px 14px rgba(16,24,40,0.06)' } as object,
  brandCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  socialLabel: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepTile: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  stepTitle: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  stepText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
});

export default function InviteScreen() {
  return (
    <NeedsAccount>
      <Invite />
    </NeedsAccount>
  );
}
