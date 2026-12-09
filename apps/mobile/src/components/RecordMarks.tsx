import { StyleSheet, View } from 'react-native';
import { colors } from '@/lib/theme';

/** A record, one mark per settled call, so "9 of 13" can be seen as well as read. Profile and maker pages. */
export function RecordMarks({ called, missed, results }: { called: number; missed: number; /** Each settled call's result, newest first, when the calls are listed: square N is call N. */ results?: boolean[] }) {
  const total = called + missed;
  const marks = results && results.length === total ? results : Array.from({ length: total }, (_, i) => i < called);
  // One or two marks read as stray squares; the numbers already say it.
  if (total < 3) return null;
  return (
    <View style={s.marks} accessible accessibilityLabel={`Record: ${called} called, ${missed} missed`}>
      {marks.map((hit, i) => (
        <View key={i} style={[s.mark, hit ? s.hit : s.miss]} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  marks: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  mark: { width: 12, height: 12, borderRadius: 3 },
  hit: { backgroundColor: colors.gain },
  miss: { backgroundColor: colors.lossSoft, borderWidth: 1, borderColor: colors.loss },
});
