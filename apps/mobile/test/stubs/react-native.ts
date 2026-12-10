// Node test stand-in for react-native: only what pure lib code touches.
export const Platform = { OS: 'web' as const, select: <T,>(o: { web?: T; default?: T }) => o.web ?? o.default };
