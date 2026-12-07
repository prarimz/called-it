import { useState } from 'react';
import { Linking } from 'react-native';
import { SettingRow } from '@/components/ui';
import { INVITE_BONUS, useReferrals } from '@/lib/referrals';
import { usd } from '@/lib/format';
import { colors } from '@/lib/theme';

/** Profile settings rows: copy your invite link, share it on X, and what it's earned. */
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
      // Clipboard blocked.
    }
  };
  const shareX = () => {
    const text = 'I make calls on the world with practice money on Foresia. Join me';
    Linking.openURL(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`).catch(() => {});
  };

  return (
    <>
      <SettingRow
        label="Invite friends"
        hint={joined ? `${joined} joined · ${usd(earned, { cents: false })} practice money earned` : `$${INVITE_BONUS} practice money for each friend who joins`}
        value={copied ? 'Copied' : 'Copy link'}
        valueColor={copied ? colors.gain : colors.accent}
        onPress={copy}
        divider
      />
      <SettingRow label="Share invite on X" value="" onPress={shareX} divider />
    </>
  );
}
