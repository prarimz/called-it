import { router } from 'expo-router';
import type { Take } from '@called-it/shared';

/** What tapping Doubt does everywhere: open the screen to put money against the call. */
export function useDoubt() {
  return (t: Take) => router.push(`/take/doubt?id=${encodeURIComponent(t.id)}`);
}
