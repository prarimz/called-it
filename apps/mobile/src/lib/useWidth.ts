import { useLayoutEffect, useRef, useState } from 'react';
import { Platform, type LayoutChangeEvent, View } from 'react-native';

/**
 * A view's width, known before the first paint on web: onLayout fires a frame late
 * there, so a chart drawn from it would pop in after the page around it. Measured
 * synchronously in a layout effect, then kept up to date by onLayout.
 */
export function useWidth() {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as unknown as HTMLElement | null;
    const w = el?.getBoundingClientRect?.().width ?? 0;
    if (w > 0) setWidth(w);
  }, []);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  return { ref, width, onLayout };
}
