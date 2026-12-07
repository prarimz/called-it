import { useEffect, useMemo, useState } from 'react';
import { glassStyle } from '@/components/Glass';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { assetById, RULES } from '@called-it/shared';
import { Avatar, AvatarStack, Badge, Button, ChunkyButton, Gain, Screen, TextTabs, TopBar } from '@/components/ui';
import { Toast } from '@/components/Toast';
import { AssetLogo } from '@/components/AssetLogo';
import { ThemeBar, ThemeList } from '@/components/Themes';
import { CheckPanel } from '@/components/CheckPanel';
import { WhatIf } from '@/components/WhatIf';
import { TakeUpdates } from '@/components/TakeUpdates';
import { groupThemes, takeTitle } from '@/lib/themes';
import { Icon } from '@/components/Icon';
import { LineChart } from '@/components/LineChart';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { believePct, callProgress, daysLeft, timeLeft, topicOf } from '@/lib/topics';
import { MAKER_SHARE_PCT, makerEarnings, makerRecord, recordLabel, takeEarnings } from '@/lib/rewards';
import { gainPct, horizonLabel, shortDate, usd } from '@/lib/format';
import { fetchTake } from '@/lib/sync';
import { colors, fonts, radius, space, type } from '@/lib/theme';

const RANGES = ['1W', '1M', 'All'] as const;
type Range = (typeof RANGES)[number];
const BACKERS = ['Maya', 'Devon', 'Priya', 'Sam', 'Leo', 'Ana', 'Kai', 'Noor'];

export default function TakeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { takes, trending, resolved, remote, cacheTake, copyTake, resetDraft, updateDraft, sellTake, refreshValues, addTakeUpdate } = useStore();
  const take = useMemo(() => [...takes, ...trending, ...resolved].find((t) => t.id === id) ?? remote[id], [takes, trending, resolved, remote, id]);
  const [looking, setLooking] = useState(!take);
  const believeTake = useBelieve();
  useEffect(() => {
    void refreshValues();
    const timer = setInterval(() => void refreshValues(), 60_000);
    return () => clearInterval(timer);
  }, [refreshValues]);
  // Not one of ours or a sample: it's a shared link, so fetch it from the server.
  useEffect(() => {
    if (take) return setLooking(false);
    let live = true;
    fetchTake(id).then((t) => {
      if (!live) return;
      if (t) cacheTake(t);
      setLooking(false);
    });
    return () => {
      live = false;
    };
  }, [id, take, cacheTake]);
  const mine = takes.some((t) => t.id === id);
  const [range, setRange] = useState<Range>('All');
  const [scrub, setScrub] = useState<number | null>(null);
  const [confirmSell, setConfirmSell] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  if (!take && looking) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.small}>Loading this call…</Text>
      </Screen>
    );
  }

  if (!take) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.h2}>This call isn’t here anymore</Text>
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
  const maker = makerRecord(take.authorHandle);
  const chart = range === '1W' ? take.history.slice(-7) : range === '1M' ? take.history.slice(-30) : take.history;
  // "All" is the whole take, so it matches the headline number exactly.
  const rangeGain = range === 'All' ? g : gainPct(chart[0], chart[chart.length - 1]);

  const believe = () => believeTake(take);
  const doubt = () => {
    resetDraft();
    updateDraft({ text: `I doubt it: ${take.text}` });
    router.push('/take/new');
  };
  const sell = () => {
    if (!confirmSell) return setConfirmSell(true);
    sellTake(take.id);
    router.dismissAll();
    router.replace('/home');
  };

  const footer = !live ? (
    <Button label="Make a call like this" onPress={() => { resetDraft(); updateDraft({ text: take.text }); router.push('/take/new'); }} />
  ) : mine ? (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <Button label="Share" variant="secondary" icon="share" style={{ flex: 1 }} onPress={() => router.push(`/take/share?id=${take.id}`)} />
      <Pressable onPress={sell} style={({ pressed }) => [s.sell, confirmSell && s.sellConfirm, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button">
        <Text style={[type.h3, { color: confirmSell ? colors.white : colors.ink }]}>{confirmSell ? `Sell for ${usd(take.valueUsd)}` : 'Sell'}</Text>
      </Pressable>
    </View>
  ) : (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <ChunkyButton tone="believe" label="Believe" onPress={believe} />
      <ChunkyButton tone="doubt" label="Doubt" onPress={doubt} />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen footer={footer}>
        <TopBar
          right={
            <Pressable onPress={() => router.push(`/take/share?id=${take.id}`)} hitSlop={10} style={({ pressed }) => [s.iconBtn, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel="Share">
              <Icon name="share" size={18} />
            </Pressable>
          }
        />

        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <AssetLogo id={take.portfolio.holdings[0].assetId} size={30} />
            <Text style={type.small}>{topic?.label ?? 'Idea'} · {mine ? 'Your call' : `@${take.authorHandle}`} · {take.portfolio.risk}</Text>
          </View>
          <Text style={s.title}>{takeTitle(take)}</Text>
          <Text style={[type.body, { color: colors.muted }]}>{take.text}</Text>
          {live ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={s.liveDot} />
              <Text style={[type.small, { color: daysLeft(take.resolvesAt) <= 14 ? colors.loss : colors.ink, fontFamily: fonts.bodySemi }]}>{daysLeft(take.resolvesAt) <= 60 ? timeLeft(take.resolvesAt) : `Ends ${shortDate(take.resolvesAt)}`}</Text>
              {take.practice && <Badge label="Practice" tone="ink" />}
              {take.autopilot.enabled && <Badge label="Autopilot" tone="accent" icon="bolt" />}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Badge label={take.status === 'called' ? 'Called it ✓' : 'Missed ✗'} tone={take.status === 'called' ? 'gain' : 'loss'} />
              <Text style={type.small}>Settled {shortDate(take.resolvesAt)}</Text>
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
                <Text style={[type.small, { color: up ? colors.gain : colors.loss }]}>Worth now {up ? '+' : '−'}{usd(Math.abs(take.valueUsd - take.investedUsd))}</Text>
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

          <LineChart data={chart} height={150} baseline color={rangeGain >= 0 ? colors.gain : colors.loss} onScrub={setScrub} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <TextTabs options={RANGES.map((r) => ({ key: r, label: r }))} value={range} onChange={setRange} />
            <View style={{ flex: 1 }} />
            {scrub !== null || range !== 'All' ? (
              <Gain value={scrub !== null ? gainPct(chart[0], chart[scrub]) : rangeGain} style={{ fontSize: 13 }} />
            ) : null}
          </View>
          {take.marketPct !== undefined ? (() => {
            const lead = g - take.marketPct;
            const ahead = lead >= 0;
            return (
              <View style={s.market}>
                <Text style={[s.marketPts, { color: ahead ? colors.gain : colors.loss }]}>{ahead ? '+' : '−'}{Math.abs(lead).toFixed(1)} pts</Text>
                <Text style={type.small}>
                  {ahead ? 'ahead of' : 'trailing'} the market (S&amp;P 500 {take.marketPct >= 0 ? '+' : '−'}{Math.abs(take.marketPct).toFixed(1)}% since called)
                </Text>
              </View>
            );
          })() : null}
        </View>

        {mine && live && (() => {
          const p = callProgress(take);
          return (
            <View style={{ gap: space.md }}>
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={[type.label, { color: colors.ink }]}>Day {p.day}</Text>
                  <Text style={type.small}>{p.total} days</Text>
                </View>
                <View style={s.progress}><View style={[s.progressFill, { width: `${(p.day / p.total) * 100}%` }]} /></View>
              </View>
              <CheckPanel take={take} />
            </View>
          );
        })()}

        <View style={{ gap: space.sm }}>
          <View style={s.split}>
            <View style={{ flex: yes, backgroundColor: colors.accent }} />
            <View style={{ flex: 100 - yes, backgroundColor: colors.line }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[type.small, { color: colors.accent, fontFamily: fonts.bodySemi, fontVariant: ['tabular-nums'] }]}>{yes}% believe</Text>
            <Text style={[type.small, { color: colors.muted, fontFamily: fonts.bodySemi, fontVariant: ['tabular-nums'] }]}>{100 - yes}% doubt</Text>
          </View>
          <AvatarStack names={take.copies > 0 ? BACKERS.slice(take.copies % 4) : []} label={take.copies > 0 ? `${take.copies.toLocaleString()} backing this call` : 'No one backing it yet'} />
        </View>

        {mine && !take.copiedFromId ? (
          <View style={s.maker}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Text style={type.h3}>Your earnings</Text>
              <Text style={s.makerEarned}>{usd(takeEarnings(take), { cents: true })}</Text>
            </View>
            <Text style={type.small}>
              {take.copies > 0 ? `${take.copies.toLocaleString()} people backing. ` : 'No backers yet. '}You earn {MAKER_SHARE_PCT}% a year of what they put in.
            </Text>
          </View>
        ) : !mine ? (
          <Pressable onPress={() => router.push(`/maker/${take.authorHandle}`)} accessibilityRole="button" style={({ pressed }) => [s.maker, pressed && { opacity: 0.7 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Avatar name={take.authorHandle} size={36} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.h3}>@{take.authorHandle}</Text>
                <Text style={type.small}>{recordLabel(maker)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={s.makerEarned}>{usd(makerEarnings(take.authorHandle, [take]), { cents: false })}</Text>
                <Text style={type.small}>earned</Text>
              </View>
            </View>
            <Text style={type.small}>Makers earn {MAKER_SHARE_PCT}% a year of what backers put in.</Text>
          </Pressable>
        ) : null}

        {/* Only the maker posts updates, and only on their own live call (not a copy). */}
        <TakeUpdates take={take} canPost={Boolean(mine && live && !take.copiedFromId)} onPost={(text) => addTakeUpdate(take.id, text)} />

        <View style={{ gap: space.md }}>
          <Text style={type.section}>What it holds</Text>
          <ThemeBar groups={groupThemes(take.portfolio.holdings)} />
          <ThemeList groups={groupThemes(take.portfolio.holdings)} />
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
                      {a && <Text style={[type.small, { fontSize: 12 }]}>{a.class === 'Prediction' ? `${Math.round(a.price * 100)}% chance` : a.class}</Text>}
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

        <WhatIf holdings={take.portfolio.holdings} />

        <View style={{ gap: space.md }}>
          <Text style={type.section}>The thinking</Text>
          <Text style={[type.body, { color: colors.ink }]}>{take.portfolio.idea ?? take.portfolio.thesis}</Text>
          {take.portfolio.chat ? <Text style={type.small}>Built after asking: {take.portfolio.chat.question} · {take.portfolio.chat.answer}</Text> : null}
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

      <Toast message={toast} />
    </View>
  );
}

const s = StyleSheet.create({
  market: { flexDirection: 'row', alignItems: 'baseline', gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, flexWrap: 'wrap' },
  marketPts: { fontFamily: fonts.bodyBold, fontSize: 15, fontVariant: ['tabular-nums'] },
  progress: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.ink },
  signal: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 11 },
  signalMark: { width: 14, fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  maker: { gap: space.sm, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 14 },
  makerEarned: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', ...glassStyle('thin') },
  title: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: colors.ink },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.gain },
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
