import { Fragment, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Group } from './ui';
import { colors, fonts, space } from '@/lib/theme';

/** Today / Yesterday / This week, then the month ("November", or "November 2025" in another year). */
export type DayBucket = string;

/** Which label an ISO time falls under, in local time. */
export function dayBucket(iso: string, now = new Date()): DayBucket {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const t = Date.parse(iso);
  const day = 86_400_000;
  if (t >= start.getTime()) return 'Today';
  if (t >= start.getTime() - day) return 'Yesterday';
  if (t >= start.getTime() - 6 * day) return 'This week';
  const d = new Date(t);
  return d.toLocaleDateString('en-US', d.getFullYear() === now.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' });
}

/** The month an ISO time falls in ("December", or "November 2025" in another year). */
export function monthBucket(iso: string, now = new Date()): DayBucket {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', d.getFullYear() === now.getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' });
}

/**
 * One grouped list with small day labels (Today / Yesterday / This week, then months).
 * `render` gets each item and whether it's the first under its label (no hairline on top).
 * Items should already be sorted newest first.
 */
export function DayGroups<T>({ items, at, render, empty, byMonth }: { items: T[]; at: (item: T) => string; render: (item: T, first: boolean) => ReactNode; empty?: ReactNode; /** Month labels only ("December"), for long histories. */ byMonth?: boolean }) {
  if (!items.length) return <Group>{empty}</Group>;
  let last: DayBucket | null = null;
  return (
    <Group>
      {items.map((item, i) => {
        const b = byMonth ? monthBucket(at(item)) : dayBucket(at(item));
        const head = b !== last;
        last = b;
        return (
          <Fragment key={i}>
            {head && (
              <View style={[{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 2 }, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}>
                <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.muted }} accessibilityRole="header">{b}</Text>
              </View>
            )}
            {render(item, head)}
          </Fragment>
        );
      })}
    </Group>
  );
}
