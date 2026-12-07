import type { GestureResponderEvent } from 'react-native';

/**
 * Drag (touch) or hover (mouse, web) across a chart to pick a point.
 * Returns View props; `set(null)` when the finger lifts or the mouse leaves.
 * Vertical scrolling still wins: the scroll view can take the gesture over,
 * which ends the scrub.
 */
export function scrubProps(width: number, count: number, pad: number, set: (i: number | null) => void) {
  const at = (x: number) => {
    if (count < 2 || width <= pad * 2) return null;
    const i = Math.round(((x - pad) / (width - pad * 2)) * (count - 1));
    return Math.max(0, Math.min(count - 1, i));
  };
  const fromTouch = (e: GestureResponderEvent) => set(at(e.nativeEvent.locationX));
  return {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderGrant: fromTouch,
    onResponderMove: fromTouch,
    onResponderRelease: () => set(null),
    onResponderTerminate: () => set(null),
    // Web: follow the mouse without a click.
    onPointerMove: (e: { nativeEvent: { pointerType?: string; clientX: number }; currentTarget: unknown }) => {
      if (e.nativeEvent.pointerType !== 'mouse') return;
      const rect = (e.currentTarget as { getBoundingClientRect?: () => { left: number } }).getBoundingClientRect?.();
      if (rect) set(at(e.nativeEvent.clientX - rect.left));
    },
    onPointerLeave: () => set(null),
  };
}
