import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '@/lib/theme';

/** A record, one mark per settled call, so "9 of 13" can be seen as well as read. Profile and maker pages. */
export function RecordMarks({ called, missed, results }: { called: number; missed: number; /** Each settled call's result, newest first, when the calls are listed: square N is call N. */ results?: boolean[] }) {
  const total = called + missed;
  const marks = results && results.length === total ? results : Array.from({ length: total }, (_, i) => i < called);
  // One or two marks read as stray squares; the numbers already say it.
  if (total < 3) return null;
  return (
    <View style={s.marks} accessibilityLabel={`Record: ${called} called, ${missed} missed`}>
      {/* Eight fit in a stat cell; past that, the newest six and a count. */}
      {(marks.length > 8 ? marks.slice(0, 6) : marks).map((hit, i) => (
        <View key={i} style={[s.mark, hit ? s.hit : s.miss]} />
      ))}
      {marks.length > 8 && <Text style={s.more}>+{marks.length - 6}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  marks: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 6 },
  more: { fontFamily: fonts.bodyMedium, fontSize: 11, lineHeight: 12, color: colors.muted, marginLeft: 2 },
  mark: { width: 8, height: 8, borderRadius: 2 },
  hit: { backgroundColor: colors.gain },
  miss: { backgroundColor: colors.loss, opacity: 0.85 },
});
