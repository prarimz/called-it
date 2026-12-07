import { router } from 'expo-router';
import type { Take } from '@called-it/shared';
import { useStore } from '@/state/store';

/**
 * What tapping Believe does everywhere: with quick copy on (and enough cash),
 * back the take instantly; otherwise open the copy flow to review it first.
 */
export function useBelieve() {
  const { quickCopyUsd, cash, quickCopy, copyTake } = useStore();
  return (t: Take) => {
    if (quickCopyUsd > 0 && cash >= quickCopyUsd && quickCopy(t)) return;
    copyTake(t);
    router.push('/take/portfolio');
  };
}
