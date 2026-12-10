/**
 * Tapping the tab you're already on scrolls that tab back to the top (iOS behaviour).
 * Switching tabs never touches scroll: each tab keeps its place.
 */
const listeners = new Set<() => void>();

export function emitTabReselect() {
  listeners.forEach((l) => l());
}

export function onTabReselect(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
