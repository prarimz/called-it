import type { Take } from '@called-it/shared';
import type { CardStyle } from '@/components/ShareCard';

/** Native: no canvas yet (needs react-native-view-shot). Web: lib/cardImage.web.ts. */
export async function renderCardPng(_take: Take, _style?: CardStyle): Promise<string | null> {
  return null;
}

export async function saveCardImage(_take: Take, _style: CardStyle): Promise<boolean> {
  return false;
}
