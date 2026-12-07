import { useEffect, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { assetById, RULES } from '@called-it/shared';
import { AvatarStack, Badge, Button, Chip, ChunkyButton, Gain, Screen, TopBar } from '@/components/ui';
import { AssetLogo } from '@/components/AssetLogo';
import { Icon } from '@/components/Icon';
import { LineChart } from '@/components/LineChart';
import { shareTake } from '@/components/TakeCards';
import { useStore } from '@/state/store';
import { believePct, daysLeft, topicOf } from '@/lib/topics';
import { gainPct, horizonLabel, shortDate, usd } from '@/lib/format';
import { colors, fonts, radius, space, type } from '@/lib/theme';

const RANGES = ['1W', '1M', 'All'] as const;
type Range = (typeof RANGES)[number];
const BACKERS = ['Maya', 'Devon', 'Priya', 'Sam', 'Leo', 'Ana', 'Kai', 'Noor'];

export default function TakeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { takes, trending, resolved, copyTake, resetDraft, updateDraft, sellTake } = useStore();
  const take = useMemo(() => [...takes, ...trending, ...resolved].find((t) => t.id === id), [takes, trending, resolved, id]);
  const mine = takes.some((t) => t.id === id);
  const [range, setRange] = useState<Range>('All');
  const [confirmSell, setConfirmSell] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  if (!take) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.h2}>This take isn’t here anymore</Text>
        <Text style={type.small}>It may have been sold or removed.</Text>
        <Button label="Back to Home" variant="secondary" onPress={() => router.replace('/home')} />
      </Screen>
    );
  }

  const g = gainPct(take.investedUsd, take.valueUsd);
  const up = g >= 0;
  const live = take.status === 'live';
  const topic = topicOf(take);
  const yes = believePct(take);
  const chart = range === '1W' ? take.history.slice(-7) : range === '1M' ? take.history.slice(-30) : take.history;
  // "All" is the whole take, so it matches the headline number exactly.
  const rangeGain = range === 'All' ? g : gainPct(chart[0], chart[chart.length - 1]);

  const believe = () => {
    copyTake(take);
    router.push('/take/portfolio');
  };
  const doubt = () => {
    resetDraft();
    updateDraft({ text: `${take.text}? I don't buy it` });
    router.push('/take/new');
  };
  const sell = () => {
    if (!confirmSell) return setConfirmSell(true);
    sellTake(take.id);
    router.dismissAll();
    router.replace('/home');
  };

  const footer = !live ? (
    <Button label="Make a take like this" onPress={() => { resetDraft(); updateDraft({ text: take.text }); router.push('/take/new'); }} />
  ) : mine ? (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <Button label="Share" variant="secondary" icon="share" style={{ flex: 1 }} onPress={() => shareTake(take, setToast)} />
      <Pressable onPress={sell} style={({ pressed }) => [s.sell, confirmSell && s.sellConfirm, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={[type.h3, { color: confirmSell ? colors.white : colors.ink }]}>{confirmSell ? `Sell for ${usd(take.valueUsd)}` : 'Sell'}</Text>
      </Pressable>
    </View>
  ) : (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <ChunkyButton tone="gain" label="Believe" value={`${yes}%`} onPress={believe} />
      <ChunkyButton tone="loss" label="Doubt" value={`${100 - yes}%`} onPress={doubt} />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen footer={footer}>
        <TopBar
          right={
            <Pressable onPress={() => shareTake(take, setToast)} hitSlop={10} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Share">
              <Icon name="share" size={18} />
            </Pressable>
          }
        />

        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <AssetLogo id={take.portfolio.holdings[0].assetId} size={30} />
            <Text style={type.small}>{topic?.label ?? 'Idea'} · {mine ? 'Your take' : `@${take.authorHandle}`} · {take.portfolio.risk}</Text>
          </View>
          <Text style={s.title}>{take.text}</Text>
          {live ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={s.liveDot} />
              <Text style={[type.small, { color: colors.loss, fontFamily: fonts.bodySemi }]}>{daysLeft(take.resolvesAt)}d left</Text>
              <Text style={type.small}>· resolves {shortDate(take.resolvesAt)}</Text>
              {take.autopilot.enabled && <Badge label="Autopilot" tone="accent" icon="bolt" />}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Badge label={take.status === 'called' ? 'Called it ✓' : 'Missed ✗'} tone={take.status === 'called' ? 'gain' : 'loss'} />
              <Text style={type.small}>Resolved {shortDate(take.resolvesAt)}</Text>
            </View>
          )}
        </View>

        <View style={s.panel}>
          {mine ? (
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.small}>Put in</Text>
                <Text style={s.big}>{usd(take.investedUsd)}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.small, { color: up ? colors.gain : colors.loss }]}>Worth now {up ? '▲' : '▼'} {usd(Math.abs(take.valueUsd - take.investedUsd))}</Text>
                <Text style={[s.big, { color: up ? colors.gain : colors.loss }]}>{usd(take.valueUsd)}</Text>
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View style={{ gap: 2 }}>
                <Text style={type.small}>{live ? 'Since called' : 'Final result'}</Text>
                <Gain value={g} style={{ fontSize: 30, lineHeight: 34 }} />
              </View>
              <Text style={[type.small, { textAlign: 'right' }]}>on {usd(take.investedUsd, { cents: false })} put in{'\n'}by @{take.authorHandle}</Text>
            </View>
          )}

          <LineChart data={chart} height={150} baseline color={rangeGain >= 0 ? colors.gain : colors.loss} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            {RANGES.map((r) => <Chip key={r} label={r} selected={r === range} onPress={() => setRange(r)} />)}
            <View style={{ flex: 1 }} />
            <Gain value={rangeGain} style={{ fontSize: 13 }} />
          </View>
        </View>

        <View style={{ gap: space.sm }}>
          <View style={s.split}>
            <View style={{ flex: yes, backgroundColor: colors.gain }} />
            <View style={{ flex: 100 - yes, backgroundColor: colors.loss }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[type.small, { color: colors.gain, fontFamily: fonts.bodySemi, fontVariant: ['tabular-nums'] }]}>{yes}% believe</Text>
            <AvatarStack names={take.copies > 0 ? BACKERS.slice(take.copies % 4) : []} label={take.copies > 0 ? `${take.copies.toLocaleString()} backing` : 'No one yet'} />
            <Text style={[type.small, { color: colors.loss, fontFamily: fonts.bodySemi, fontVariant: ['tabular-nums'] }]}>{100 - yes}% doubt</Text>
          </View>
        </View>

        <View style={{ gap: space.md }}>
          <Text style={type.section}>What it holds</Text>
          <View style={s.legs}>
            {take.portfolio.holdings.map((h, i) => {
              const a = assetById(h.assetId);
              const name = a?.name ?? h.assetId;
              return (
                <View key={h.assetId} style={[s.leg, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}>
                  <AssetLogo id={h.assetId} size={36} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      <Text style={[type.h3, { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
                      {a && <Text style={[type.small, { fontSize: 12 }]}>{a.class}</Text>}
                    </View>
                    <View style={s.track}>
                      <View style={[s.fill, { width: `${(h.weight / RULES.maxHoldingWeight) * 100}%` }]} />
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2, minWidth: 54 }}>
                    <Text style={[type.h3, { fontFamily: fonts.bodyBold, fontVariant: ['tabular-nums'] }]}>{h.weight}%</Text>
                    {a && <Gain value={a.change24h} style={{ fontSize: 12 }} />}
                  </View>
                </View>
              );
            })}
          </View>
          <Text style={[type.small, { fontSize: 12 }]}>Today’s moves shown. No holding goes over {RULES.maxHoldingWeight}%.</Text>
        </View>

        <View style={{ gap: space.md }}>
          <Text style={type.section}>The thinking</Text>
          <Text style={[type.body, { color: colors.ink }]}>{take.portfolio.thesis}</Text>
          <View style={s.falsifier}>
            <Text style={[type.label, { color: colors.loss }]}>Wrong if</Text>
            <Text style={type.body}>{take.portfolio.falsifier}</Text>
          </View>
          <Text style={type.small}>{horizonLabel(take.portfolio.horizon)} · {take.portfolio.risk} · called {shortDate(take.createdAt)}</Text>
        </View>

        {mine && live && (
          <Pressable onPress={() => router.navigate('/activity')} style={({ pressed }) => [s.autopilot, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Icon name="bolt" size={18} color={colors.ink} />
            <View style={{ flex: 1 }}>
              <Text style={type.h3}>Autopilot is {take.autopilot.enabled ? 'on' : 'off'}</Text>
              <Text style={type.small}>{take.autopilot.enabled ? 'See every move it made in Activity' : 'Turn it on from Profile'}</Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.faint} />
          </Pressable>
        )}
      </Screen>

      {toast && (
        <View style={s.toast} pointerEvents="none">
          <Icon name="check" size={16} color={colors.white} />
          <Text style={{ color: colors.white, fontWeight: '600', flex: 1 }}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  iconBtn: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  title: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: colors.ink },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.loss },
  panel: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.md },
  big: { fontFamily: fonts.bodyBold, fontSize: 24, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] },
  split: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 },
  legs: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  leg: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  track: { height: 5, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3, backgroundColor: colors.ink },
  falsifier: { gap: 4, borderLeftWidth: 2, borderLeftColor: colors.loss, paddingLeft: space.md },
  autopilot: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  autoIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  sell: { flex: 1, height: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.card },
  sellConfirm: { backgroundColor: colors.loss, borderColor: colors.loss },
  toast: { position: 'absolute', left: space.lg, right: space.lg, top: space.xl + 20, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.ink, borderRadius: radius.md, padding: space.md + 2 },
});
