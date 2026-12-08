import { router } from 'expo-router';
import { SettingRow } from '@/components/ui';
import { INVITE_BONUS, useReferrals } from '@/lib/referrals';
import { colors } from '@/lib/theme';

/** Profile settings row that opens the Invite friends screen. */
export function Invite() {
  const { link, joined } = useReferrals();
  if (!link) return null;
  return (
    <SettingRow
      label="Invite friends"
      hint={joined ? `${joined} joined so far` : `$${INVITE_BONUS} practice money for each friend who joins`}
      value={`Earn $${INVITE_BONUS}`}
      valueColor={colors.accent}
      onPress={() => router.push('/invite')}
      divider
    />
  );
}
