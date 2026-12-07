import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ASSETS, adjustBasket, assetById, type Adjustment, type Holding, type Take } from '@called-it/shared';
import { Button } from './ui';
import { Icon } from './Icon';
import { useMarkets } from '@/lib/markets';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';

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

  const canSend = !!text.trim();
  const before = take.portfolio.holdings;
  const changes = result?.changed
    ? [...result.holdings.map((h) => h.assetId), ...before.map((h) => h.assetId)]
        .filter((id, i, all) => all.indexOf(id) === i)
        .map((id) => ({ id, from: before.find((h) => h.assetId === id)?.weight ?? 0, to: result.holdings.find((h) => h.assetId === id)?.weight ?? 0 }))
        .filter((c) => c.from !== c.to)
    : [];

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section} accessibilityRole="header">Ask the agent</Text>
      <View style={s.box}>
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
        <Pressable
          onPress={() => ask()}
          disabled={!canSend}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !canSend }}
          style={({ pressed }) => [s.send, !canSend && s.sendOff, pressed && canSend && s.pressed]}
        >
          <Icon name="arrow-right" size={16} color={colors.white} />
        </Pressable>
      </View>

      {!result && (
        <View style={s.tries}>
          {TRY.map((t) => (
            <Pressable key={t} onPress={() => ask(t)} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="button" accessibilityLabel={`Ask: ${t}`} style={({ pressed }) => [s.try, pressed && s.tryPressed]}>
              <Text style={[s.tryText, oneLine]} numberOfLines={1}>{t}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {result && (
        <View style={s.reply} accessibilityLiveRegion="polite">
          <Text style={[s.asked, oneLine]} numberOfLines={1}>“{result.asked}”</Text>
          <Text style={type.body}>{result.reply}</Text>
          {changes.length > 0 && (
            <View style={s.changes}>
              {changes.map((c, i) => (
                <View
                  key={c.id}
                  style={[s.change, i > 0 && s.changeLine]}
                  accessible
                  accessibilityLabel={`${name(c.id)}, ${c.from}% to ${c.to}%`}
                >
                  <Text style={[s.changeName, oneLine]} numberOfLines={1}>{name(c.id)}</Text>
                  <Text style={[s.num, s.from]}>{c.from}%</Text>
                  <Icon name="arrow-right" size={12} color={colors.faint} />
                  <Text style={[s.num, s.to, { color: c.to > c.from ? colors.gain : colors.loss }]}>{c.to}%</Text>
                </View>
              ))}
            </View>
          )}
          <View style={s.actions}>
            <Button label={result.changed ? 'Cancel' : 'OK'} variant="secondary" style={s.action} onPress={() => setResult(null)} />
            {result.changed && (
              <Button
                label="Apply"
                style={s.action}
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
  box: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 48, paddingLeft: space.lg, paddingRight: 6, borderRadius: 24, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  input: { flex: 1, alignSelf: 'stretch', fontFamily: fonts.body, fontSize: 15, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
  // 36 inside a 48 pill (6 inset each side) keeps the corners concentric.
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  sendOff: { backgroundColor: colors.faint },
  pressed: { transform: [{ scale: 0.96 }] },
  tries: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  try: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.fill },
  tryPressed: { backgroundColor: colors.line, transform: [{ scale: 0.96 }] },
  tryText: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.ink },
  reply: { gap: space.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: space.lg },
  asked: { ...type.small },
  changes: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40 },
  changeLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  changeName: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: colors.ink },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right', minWidth: 36 },
  from: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  to: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1, height: 44 },
});
