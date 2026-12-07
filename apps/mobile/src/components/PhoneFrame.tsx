import type { ReactNode } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { colors } from '@/lib/theme';

/** On wide web screens, show the app in a phone-sized column. Native is untouched. */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  if (Platform.OS !== 'web') return <>{children}</>;
  if (width <= 500) return <View style={{ flex: 1, backgroundColor: colors.bg }}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: 390,
          height: Math.min(844, height - 32),
          borderRadius: 40,
          overflow: 'hidden',
          backgroundColor: colors.bg,
          borderWidth: 8,
          borderColor: colors.ink,
          boxShadow: '0 30px 60px rgba(14,14,16,0.18)',
        }}
      >
        {children}
      </View>
    </View>
  );
}
