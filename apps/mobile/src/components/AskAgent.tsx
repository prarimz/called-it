import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ASSETS, adjustBasket, assetById, type Adjustment, type Holding, type Take } from '@called-it/shared';
import { Button } from './ui';
import { Icon } from './Icon';
import { useMarkets } from '@/lib/markets';
import { colors, fonts, radius, space, type } from '@/lib/theme';

const TRY = ['Less crypto', 'Add gold', 'Make it safer'];

/**
 * "Ask the agent" on your own call: say what you want in a few words, see the new
 * basket, approve it. It understands a short list of requests for now (see
 * adjustBasket) and nothing changes until you tap Apply.
 */
export function AskAgent({ take, onApply }: { take: Take; onApply: (holdings: Holding[], note: string) => void }) {
  const markets = useMarkets();
  const allowlist = useMemo(() => {
    const live = markets ?? [];
    return [...live, ...ASSETS.filter((a) => !live.some((m) => m.id === a.id))];
  }, [markets]);
  const [text, setText] = useState('');
  const [result, setResult] = useState<(Adjustment & { asked: string }) | null>(null);
  const name = (id: string) => allowlist.find((a) => a.id === id)?.name ?? assetById(id)?.name ?? id;

  const ask = (q = text) => {
    if (!q.trim()) return;
    setResult({ ...adjustBasket(q, take.portfolio.holdings, allowlist, { neverBuy: take.autopilot.neverBuy }), asked: q.trim() });
    setText('');
  };

  const before = take.portfolio.holdings;
  const changes = result?.changed
    ? [...result.holdings.map((h) => h.assetId), ...before.map((h) => h.assetId)]
        .filter((id, i, all) => all.indexOf(id) === i)
        .map((id) => ({ id, from: before.find((h) => h.assetId === id)?.weight ?? 0, to: result.holdings.find((h) => h.assetId === id)?.weight ?? 0 }))
        .filter((c) => c.from !== c.to)
    : [];

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section}>Ask the agent</Text>
      <View style={s.box}>
        <Icon name="bolt" size={16} color={colors.accent} />
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => ask()}
          placeholder="Less crypto, add gold…"
          placeholderTextColor={colors.muted}
          returnKeyType="send"
          style={s.input}
          accessibilityLabel="Ask the agent to change this call"
        />
        <Pressable onPress={() => ask()} disabled={!text.trim()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Send" style={[s.send, !text.trim() && { opacity: 0.35 }]}>
          <Icon name="arrow-right" size={16} color={colors.white} />
        </Pressable>
      </View>

      {!result && (
        <View style={s.tries}>
          {TRY.map((t) => (
            <Pressable key={t} onPress={() => ask(t)} accessibilityRole="button" style={({ pressed }) => [s.try, pressed && { opacity: 0.7 }]}>
              <Text style={s.tryText}>{t}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {result && (
        <View style={s.reply}>
          <Text style={[type.small, { fontSize: 12 }]}>You: {result.asked}</Text>
          <Text style={type.body}>{result.reply}</Text>
          {changes.length > 0 && (
            <View style={{ gap: 6 }}>
              {changes.map((c) => (
                <View key={c.id} style={s.change}>
                  <Text style={[type.body, { flex: 1, fontSize: 14 }]} numberOfLines={1}>{name(c.id)}</Text>
                  <Text style={[type.small, s.num]}>{c.from}%</Text>
                  <Icon name="arrow-right" size={13} color={colors.faint} />
                  <Text style={[s.num, s.to, { color: c.to > c.from ? colors.gain : colors.loss }]}>{c.to}%</Text>
                </View>
              ))}
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button label={result.changed ? 'Cancel' : 'OK'} variant="secondary" style={{ flex: 1, height: 42 }} onPress={() => setResult(null)} />
            {result.changed && (
              <Button
                label="Apply"
                style={{ flex: 1, height: 42 }}
                onPress={() => {
                  onApply(result.holdings, result.asked);
                  setResult(null);
                }}
              />
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 48, paddingLeft: 14, paddingRight: 6, borderRadius: 24, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  tries: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  try: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.fill },
  tryText: { fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.ink },
  reply: { gap: space.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: space.md },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.bg, borderRadius: radius.sm, paddingHorizontal: space.md, paddingVertical: 7 },
  num: { fontVariant: ['tabular-nums'] },
  to: { fontFamily: fonts.bodySemi, fontSize: 14 },
});
