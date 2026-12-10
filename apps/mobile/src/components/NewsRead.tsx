import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Group } from './ui';
import { readView, type NewsRead as Read, type NewsStatus } from '@/lib/newsReads';
import { timeAgo } from '@/lib/mockActivity';
import { colors, fonts, oneLine, space, type } from '@/lib/theme';

export const statusColor = (s: NewsStatus) => (s === 'on_track' ? colors.gain : s === 'watching' ? colors.warn : colors.loss);

/** "reuters.com" for a source link; null when it isn't a plain http(s) link. */
const site = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.hostname.replace(/^www\./, '') : null;
  } catch {
    return null;
  }
};

const checked = (iso: string) => {
  const a = timeAgo(iso);
  return a === 'now' ? 'Read just now' : `Read ${a} ago`;
};

/** Just the dot, for list rows. */
export function ReadDot({ status, size = 7 }: { status: NewsStatus; size?: number }) {
  return <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: statusColor(status) }} />;
}

/** A dot and the label ("On track"), for compact places. `prefix` reads e.g. "Agent’s read: "; `against` flips it for a doubt. */
export function ReadLabel({ status, prefix, against, style }: { status: NewsStatus; prefix?: string; against?: boolean; style?: object }) {
  const v = readView(status, against);
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 6 }, style]} accessible accessibilityLabel={`${prefix ?? ''}${v.label}`}>
      <ReadDot status={v.dot} />
      <Text style={[type.small, oneLine, { color: colors.ink, fontFamily: fonts.bodySemi }]} numberOfLines={1}>{prefix}{v.label}</Text>
    </View>
  );
}

/**
 * The agent's daily read: status, one sentence, 2-4 signals (↑ supports the call,
 * ↓ cuts against it), when it was checked. `children` sit under the signals (e.g. the
 * "You're wrong if" line when the call is at risk). `sample` adds the preview label.
 */
export function NewsReadCard({ read, sample, against, record, children }: { read: Read; sample?: boolean; against?: boolean; /** How the agent's own ideas on this call have done. */ record?: { scored: number; helped: number } | null; children?: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <Group style={{ padding: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <ReadLabel status={read.status} against={against} style={{ flex: 1 }} />
          <Text style={type.meta}>{checked(read.at)}</Text>
        </View>
        <Text style={[type.body, { marginTop: space.sm }]}>{read.summary}</Text>
        {read.changed ? <Text style={[type.small, { marginTop: space.xs }]}>Since the last read: {read.changed}</Text> : null}
        {read.signals.length > 0 && (
          <View style={s.signals}>
            {read.signals.map((sig, i) => {
              const from = sig.url ? site(sig.url) : null;
              return (
                <View key={i} style={s.signal}>
                  <Text style={[s.mark, { color: sig.good ? colors.gain : colors.loss }]} aria-hidden>{sig.good ? '↑' : '↓'}</Text>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[type.body, { fontSize: 14, lineHeight: 20 }]} accessibilityLabel={`${sig.good ? 'Supports it' : 'Against it'}: ${sig.text}`}>{sig.text}</Text>
                    {from ? (
                      <Pressable onPress={() => Linking.openURL(sig.url!).catch(() => {})} accessibilityRole="link" accessibilityLabel={`Source, ${from}`} hitSlop={6} style={({ pressed }) => [{ alignSelf: 'flex-start' }, pressed && { opacity: 0.6 }]}>
                        <Text style={s.source}>{from}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
        {record && record.scored > 0 ? <Text style={[type.meta, { marginTop: space.xs }]}>Its ideas so far: {record.helped} of {record.scored} beat keeping the old mix</Text> : null}
        {children}
      </Group>
      {sample ? <Text style={type.meta}>Sample read in this preview.</Text> : null}
    </View>
  );
}

/** Shown where a read will be once the agent has done its first one. */
export function NoReadYet({ fresh }: { fresh: boolean }) {
  return (
    <Group style={{ padding: space.lg }}>
      <Text style={type.small}>{fresh ? 'The agent reads the news on every call once a day. Its first read on this one arrives within a day.' : 'No news read for this call yet.'}</Text>
    </Group>
  );
}

const s = StyleSheet.create({
  signals: { marginTop: space.md, paddingTop: space.xs, borderTopWidth: 1, borderTopColor: colors.line },
  signal: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: 6 },
  source: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.muted, textDecorationLine: 'underline' },
  mark: { width: 14, textAlign: 'center', fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 20 },
});
