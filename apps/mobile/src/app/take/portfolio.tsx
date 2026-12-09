import { useCallback, useEffect, useRef, useState } from 'react';
import { NeedsAccount } from '@/components/NeedsAccount';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ASSETS, adjustBasket, assetById, RULES, type Adjustment, type AutopilotSettings } from '@called-it/shared';
import { Avatar, Button, Chip, Group, Ring, Row, Screen, Toggle, TopBar } from '@/components/ui';
import { BrandMark } from '@/components/Brand';
import { Icon } from '@/components/Icon';
import { Allocation } from '@/components/Allocation';
import { groupThemes, titleOf } from '@/lib/themes';
import { useStore } from '@/state/store';
import { horizonLabel, resolveDate, shortDate, usd } from '@/lib/format';
import { PastYear } from '@/components/WhatIf';
import { Stake } from '@/components/Markets';
import { makerRecord, MAKER_SHARE_PCT, recordLabel } from '@/lib/rewards';
import { useMarkets } from '@/lib/markets';
import { suggestions } from '@/components/AskAgent';
import { colors, fonts, space, type, oneLine } from '@/lib/theme';

// What building a portfolio does, in order. Each ticks off as it passes; the last waits for the answer.
const STEPS = ['Reading your call', 'Picking holdings', 'Checking rules'];
const STEP_MS = 2500;

function Portfolio() {
  const { generate: shouldGenerate } = useLocalSearchParams<{ generate?: string }>();
  const { draft, cash, generate, updateDraft, invest, quickCopyUsd, setQuickCopyUsd } = useStore();
  const [loading, setLoading] = useState(shouldGenerate === '1');
  const [line, setLine] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const markets = useMarkets();
  const [adjust, setAdjust] = useState<{ ask: string; r: Adjustment } | null>(null);

  const run = useCallback(() => {
    setError(null);
    setLoading(true);
    setLine(0);
    const tick = setInterval(() => setLine((l) => Math.min(l + 1, STEPS.length - 1)), STEP_MS);
    generate()
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        clearInterval(tick);
        setLoading(false);
      });
    return () => clearInterval(tick);
  }, [generate]);

  useEffect(() => {
    if (shouldGenerate !== '1' || started.current) return;
    started.current = true;
    return run();
  }, [shouldGenerate, run]);

  // Keep the invest amount inside what the user has.
  useEffect(() => {
    if (cash > 0 && draft.amount > cash) updateDraft({ amount: Math.floor(cash) });
  }, [cash, draft.amount, updateDraft]);

  if (loading) {
    return (
      <Screen>
        <TopBar />
        {/* The mark's rays light up as the build moves through its steps. */}
        <View style={s.buildArt} accessible accessibilityRole="progressbar" accessibilityLabel={`Building your portfolio. ${STEPS[line]}, step ${line + 1} of ${STEPS.length}`}>
          <View style={s.buildTile}><BrandMark size={64} color={colors.brandBright} lit={[2, 4, 5][line]} /></View>
        </View>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text style={type.h2}>Building your portfolio</Text>
          <Text style={[type.small, { textAlign: 'center' }]} numberOfLines={2}>“{draft.text}”</Text>
        </View>
        <Steps current={line} />
      </Screen>
    );
  }

  const p = draft.portfolio;
  if (error || !p) {
    return (
      <Screen>
        <TopBar />
        <Text style={type.h2}>Couldn’t build a portfolio for this call</Text>
        <Text style={type.small}>{error ?? 'Add a bit more detail to your call and try again.'}</Text>
        {error ? <Button label="Try again" onPress={run} /> : null}
        <Button label="Edit call" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  const title = titleOf(p, draft.text);
  const count = p.holdings.filter((h) => h.assetId !== 'usd').length;
  const cashPct = groupThemes(p.holdings).find((g) => g.cash)?.weight ?? 0;
  const enough = cash >= draft.amount && draft.amount > 0;
  const biggest = Math.max(...p.holdings.map((h) => h.weight));
  const ends = shortDate(resolveDate(new Date(), p.horizon).toISOString());
  const src = draft.copiedFrom;
  const ask = (request: string) => setAdjust({ ask: request, r: adjustBasket(request, p.holdings, markets?.length ? markets : ASSETS, { neverBuy: draft.autopilot.neverBuy }) });
  const apply = () => {
    if (!adjust?.r.changed) return setAdjust(null);
    updateDraft({ portfolio: { ...p, holdings: adjust.r.holdings } });
    setAdjust(null);
  };
  const amountOptions = [50, 100, 250].filter((a) => a <= cash);
  if (cash > 0 && !amountOptions.includes(Math.floor(cash))) amountOptions.push(Math.floor(cash));

  // The one decision: invest from here, then straight to the share card.
  const investNow = () => {
    const t = invest();
    router.dismissAll();
    router.replace('/home');
    router.push(`/take/share?id=${t.id}&fresh=1`);
  };

  return (
    <Screen
      footer={
        enough ? (
          <Button label={`Invest ${usd(draft.amount, { cents: false })}`} onPress={investNow} />
        ) : (
          <View style={{ gap: space.sm }}>
            <Text style={[type.small, s.num, { textAlign: 'center' }]}>
              {cash > 0 ? `You have ${usd(cash, { cents: true })}; this needs ${usd(Math.max(0, draft.amount - cash), { cents: true })} more.` : 'You have no cash to invest yet.'}
            </Text>
            <Button label="Add money to invest" icon="plus" onPress={() => router.push('/add-money')} />
          </View>
        )
      }
    >
      <TopBar title={draft.copiedFrom ? 'Back this call' : 'Your portfolio'} />

      {src && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Avatar name={src.authorHandle} size={20} />
          <Text style={[type.small, s.num, { flex: 1 }]}>
            From <Text style={{ fontFamily: fonts.bodySemi, color: colors.ink }}>@{src.authorHandle}</Text> · {recordLabel(makerRecord(src.authorHandle))} · {src.copies.toLocaleString()} backing
          </Text>
        </View>
      )}

      {/* What it is: title, your words, the shape at a glance. */}
      <View style={{ gap: space.sm }}>
        <Text style={s.take} accessibilityRole="header">{title}</Text>
        {draft.text.trim().toLowerCase() !== title.toLowerCase() ? <Text style={type.quote}>“{draft.text.trim()}”</Text> : null}
        <Text style={[type.meta, s.num]}>{horizonLabel(p.horizon)} · {p.risk} · ends {ends}</Text>
        <Text style={[type.meta, s.num]}>{count} holdings · biggest {biggest}% · {cashPct ? `${cashPct}% cash` : 'no cash'}</Text>
      </View>

      {/* The idea, and what would prove it wrong: the same card as on the call page. */}
      <View style={{ gap: space.md }}>
        <Text style={type.section}>{src ? 'Their thinking' : 'The thinking'}</Text>
        <Group style={{ padding: space.lg, gap: space.md }}>
          <Text style={type.body}>{p.thesis}</Text>
          {p.idea ? <Text style={type.small}>{p.idea}</Text> : null}
          {p.chat ? (
            <Text style={type.small}>
              {p.chat.question} <Text style={{ fontFamily: fonts.bodySemi, color: colors.ink }}>You said: {p.chat.answer}</Text>
            </Text>
          ) : null}
          <View style={s.falsifier}>
            <Text style={[type.label, { color: colors.loss, fontFamily: fonts.bodySemi }]}>{src ? 'They’re wrong if' : 'You’re wrong if'}</Text>
            <Text style={type.body}>{p.falsifier}</Text>
          </View>
        </Group>
      </View>

      <View style={{ gap: space.md }}>
        <Text style={type.section}>What you’d own</Text>
        <Allocation holdings={p.holdings} />

        {/* Change the mix before any money goes in. Rule-based, so you see exactly what moves. Not when backing: the holdings are the maker's. */}
        {!src && (
          <View style={{ gap: space.sm }}>
            <Text style={type.label}>Change the mix before you invest</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {suggestions(p.holdings).map((a) => <Chip key={a} label={a} selected={adjust?.ask === a} onPress={() => ask(a)} />)}
            </View>
            {adjust && (
              <Group style={{ padding: space.lg, gap: space.sm }}>
                <Text style={type.small}>{adjust.r.reply}</Text>
                {adjust.r.changed && (() => {
                  const ids = [...new Set([...p.holdings, ...adjust.r.holdings].map((h) => h.assetId))];
                  const rows = ids.map((id) => ({ id, from: p.holdings.find((h) => h.assetId === id)?.weight ?? 0, to: adjust.r.holdings.find((h) => h.assetId === id)?.weight ?? 0 })).filter((c) => c.from !== c.to);
                  return rows.map((c) => (
                    <View key={c.id} style={s.change} accessible accessibilityLabel={`${assetById(c.id)?.name ?? c.id}, ${c.from}% to ${c.to}%`}>
                      <Text style={[type.body, oneLine, { flex: 1, fontSize: 14 }]} numberOfLines={1}>{assetById(c.id)?.name ?? c.id}</Text>
                      <Text style={[type.small, s.num, { minWidth: 32, textAlign: 'right' }]}>{c.from}%</Text>
                      <Icon name="arrow-right" size={14} color={colors.faint} />
                      <Text style={[type.h3, s.num, { minWidth: 32, textAlign: 'right', fontSize: 14 }]}>{c.to}%</Text>
                    </View>
                  ));
                })()}
                <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xs }}>
                  <Button label="Keep it" variant="secondary" onPress={() => setAdjust(null)} style={{ flex: 1, height: 42 }} />
                  {adjust.r.changed && <Button label="Apply" onPress={apply} style={{ flex: 1, height: 42 }} />}
                </View>
              </Group>
            )}
          </View>
        )}
      </View>

      <PastYear holdings={p.holdings} />

      {src && (
        <View style={{ gap: space.sm }}>
          <Text style={type.section}>Backing @{src.authorHandle}</Text>
          <Stake take={src} />
          <Text style={type.small}>@{src.authorHandle} earns {MAKER_SHARE_PCT}% a year of what you put in. The holdings are theirs; the agent keeps your copy on track.</Text>
          <Pressable onPress={() => router.push('/how')} accessibilityRole="link" hitSlop={8} style={({ pressed }) => [{ alignSelf: 'flex-start' }, pressed && { opacity: 0.6 }]}>
            <Text style={s.edit}>How backing works</Text>
          </Pressable>
        </View>
      )}

      {/* The decision: how much, and how the agent looks after it. */}
      <View style={{ gap: space.md }}>
        <Text style={type.section} accessibilityRole="header">Your money</Text>
        <Group>
          {cash > 0 && (
            <View style={s.moneyRow}>
              <View style={s.amountHead}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={s.rowLabel}>How much</Text>
                  <Text style={[type.meta, s.num, oneLine]} numberOfLines={1}>{usd(Math.floor(cash), { cents: false })} available</Text>
                </View>
                <Text style={s.amount} accessibilityLiveRegion="polite">{usd(draft.amount, { cents: false })}</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {amountOptions.map((a) => (
                  <Chip key={a} label={a === Math.floor(cash) && a > 250 ? `All · ${usd(a, { cents: false })}` : usd(a, { cents: false })} selected={draft.amount === a} onPress={() => updateDraft({ amount: a })} />
                ))}
              </View>
            </View>
          )}
          <Pressable onPress={() => router.push('/take/autopilot')} accessibilityRole="button" accessibilityLabel={`${autopilotLine(draft.autopilot)}. Edit`} style={({ pressed }) => [s.autoRow, cash > 0 && s.line, pressed && { backgroundColor: colors.fill }]}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={s.rowLabel}>Agent</Text>
              <Text style={type.small} numberOfLines={2}>{autopilotLine(draft.autopilot).replace(/^Autopilot: /, '').replace(/^on · /, 'On · ')}</Text>
            </View>
            <Text style={s.edit}>Edit</Text>
          </Pressable>
          {draft.copiedFrom && cash > 0 ? (
            <View style={[s.line, { paddingHorizontal: space.lg }]}>
              <Toggle
                label={`Use ${usd(draft.amount, { cents: false })} for quick copy`}
                hint="Next time, tapping Back puts money in right away"
                value={quickCopyUsd > 0}
                onChange={(on) => setQuickCopyUsd(on ? draft.amount : 0)}
              />
            </View>
          ) : null}
        </Group>
      </View>

    </Screen>
  );
}

/** "Autopilot: on · asks before moves over 10%", for the one-row summary. */
function autopilotLine(a: AutopilotSettings): string {
  if (!a.enabled) return 'Autopilot: off';
  return a.askEveryChange ? 'Autopilot: on · asks before every change' : `Autopilot: on · asks before moves over ${a.maxMovePct ?? RULES.askAboveMovePct}%`;
}

/** The build's steps: done ones ticked, the current one in ink, the rest faint. */
function Steps({ current }: { current: number }) {
  return (
    <Group>
      {STEPS.map((label, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <Row key={label} first={i === 0} style={{ minHeight: 52 }}>
            <Ring p={done ? 1 : now ? 0.6 : 0} color={done || now ? colors.accent : colors.faint} size={22} />
            <Text style={[type.body, { flex: 1, color: done || now ? colors.ink : colors.faint }, now && { fontFamily: fonts.bodySemi }]}>{now ? `${label}…` : label}</Text>
          </Row>
        );
      })}
    </Group>
  );
}

const s = StyleSheet.create({
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, minHeight: 60 },
  moneyRow: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  rowLabel: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  edit: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accent },
  buildArt: { height: 300, borderRadius: 32, backgroundColor: colors.art, borderWidth: 1, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  buildTile: { width: 128, height: 128, borderRadius: 38, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center', boxShadow: colors.shadowFloat },
  take: { fontFamily: fonts.headingSemi, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, color: colors.ink },
  num: { fontVariant: ['tabular-nums'] },
  amountHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  amount: { fontFamily: fonts.headingSemi, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, color: colors.ink, fontVariant: ['tabular-nums'] },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 },
  falsifier: { gap: 4, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line },
});

export default function PortfolioScreen() {
  return (
    <NeedsAccount>
      <Portfolio />
    </NeedsAccount>
  );
}
