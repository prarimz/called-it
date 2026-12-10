import { useMemo, useRef, useState } from 'react';
import { ApprovalCard, type Ask } from './Approval';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ASSETS, DRIFT_PTS, adjustBasket, assetById, type Adjustment, type Holding, type Take } from '@called-it/shared';
import { Button } from './ui';
import { Icon } from './Icon';
import { guardrailSummary } from './Guardrails';
import { useLivePrices, useMarkets } from '@/lib/markets';
import { currentWeight } from '@/lib/allocation';
import { useAlerts } from '@/lib/alerts';
import { useStore } from '@/state/store';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';
import { DEMO_CONTENT } from '@/lib/demo';

const EVERY_MIN = 30;

type Msg = { id: number; from: 'you' | 'agent'; text: string; result?: Adjustment & { asked: string }; done?: boolean };

/**
 * The agent on your own call: whether it's watching, when it last looked and what it
 * saw, and a chat to change the call ("less crypto", "add gold"). Chat replies are
 * rule-based (adjustBasket) and nothing changes until you tap Apply.
 */
export function AskAgent({ take, onApply, ask }: { take: Take; onApply: (holdings: Holding[], note: string) => void; /** A request waiting on you: shown first, in place of the latest check. */ ask?: Ask }) {
  const { setTakeAutopilot } = useStore();
  const on = take.autopilot.enabled;
  const status = useAgentStatus(take);
  const latest = status.log[0];

  return (
    <View style={s.panel}>
      <View style={s.body}>
        <View style={s.head}>
          <Pulse on={on} />
          <View style={{ flex: 1 }}>
            <Text style={s.title} accessibilityRole="header">Agent</Text>
            <Text style={[type.small, oneLine]} numberOfLines={1}>{ask ? 'Waiting for your OK on one change' : on ? (status.lastRunAt ? `Checked ${ago(status.lastRunAt)}` : 'First check within 30 min') : 'Off'}</Text>
          </View>
          <Pressable
            onPress={() => setTakeAutopilot(take.id, { ...take.autopilot, enabled: !on })}
            accessibilityRole="switch"
            accessibilityLabel="Agent"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            hitSlop={8}
            style={[s.switch, on && s.switchOn]}
          >
            <View style={[s.knob, on && s.knobOn]} />
          </Pressable>
        </View>

        {ask ? <ApprovalCard e={ask} take={take} showCall={false} inline /> : on && latest ? <Text style={type.small}>{latest.text}</Text> : null}

        <Chat take={take} onApply={onApply} />
      </View>

      {/* The guardrails belong to the agent: its last row, not a card of their own. */}
      <Pressable onPress={() => router.push(`/take/autopilot?id=${encodeURIComponent(take.id)}`)} accessibilityRole="button" accessibilityLabel={`Guardrails: ${guardrailSummary(take.autopilot)}. Edit`} style={({ pressed }) => [s.guard, pressed && { backgroundColor: colors.fill }]}>
        <Icon name="shield" size={18} color={colors.accent} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.guardTitle}>Guardrails</Text>
          <Text style={[type.meta, oneLine]} numberOfLines={1}>{guardrailSummary(take.autopilot)}</Text>
        </View>
        <Text style={s.edit}>Edit</Text>
      </Pressable>
    </View>
  );
}

/** Changes worth offering for this mix: never "Add gold" when there's plenty already. */
export function suggestions(holdings: Holding[]): string[] {
  const out: string[] = [];
  const top = [...holdings].sort((a, b) => b.weight - a.weight)[0];
  const topName = top ? assetById(top.assetId)?.symbol ?? assetById(top.assetId)?.name : undefined;
  if (holdings.some((h) => assetById(h.assetId)?.class === 'Crypto')) out.push('Less crypto');
  else if (topName) out.push(`Less ${assetById(top.assetId)?.name ?? topName}`);
  const gold = holdings.find((h) => h.assetId === 'gold')?.weight ?? 0;
  if (gold < 10) out.push('Add gold');
  out.push('Make it safer');
  return out.slice(0, 3);
}

function Chat({ take, onApply }: { take: Take; onApply: (holdings: Holding[], note: string) => void }) {
  const markets = useMarkets();
  const allowlist = useMemo(() => {
    const live = markets ?? [];
    return [...live, ...ASSETS.filter((a) => !live.some((m) => m.id === a.id))];
  }, [markets]);
  const name = (id: string) => (id === 'usd' ? 'Cash' : allowlist.find((a) => a.id === id)?.name ?? assetById(id)?.name ?? id);
  // Changes start from what the call holds today (its current weights, as What it holds shows them).
  const live = useLivePrices();
  const holds = useMemo(() => {
    const now = take.portfolio.holdings.map((h) => Math.round(currentWeight(take, h.assetId, live)));
    const total = now.reduce((a, b) => a + b, 0);
    if (take.side === 'short' || take.valueUsd <= 0 || total <= 0) return take.portfolio.holdings;
    now[now.indexOf(Math.max(...now))] += 100 - total;
    return take.portfolio.holdings.map((h, i) => ({ ...h, weight: now[i] }));
  }, [take, live]);
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [focused, setFocused] = useState(false);
  const seq = useRef(0);

  const ask = (q = text) => {
    const asked = q.trim();
    if (!asked || typing) return;
    setText('');
    setMsgs((m) => [...m.map((x) => ({ ...x, done: true })), { id: ++seq.current, from: 'you', text: asked }]);
    setTyping(true);
    // A short beat before the reply, so it reads as an answer rather than a form result.
    setTimeout(() => {
      const r = adjustBasket(asked, holds, allowlist, { neverBuy: take.autopilot.neverBuy });
      setMsgs((m) => [...m, { id: ++seq.current, from: 'agent', text: r.reply, result: { ...r, asked } }]);
      setTyping(false);
    }, 650);
  };

  const close = (id: number) => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, done: true } : x)));
  const canSend = !!text.trim() && !typing;

  return (
    <View style={{ gap: space.sm }}>
      {/* One region that's always there, so screen readers announce each new reply. */}
      <View style={{ gap: space.sm }} accessibilityLiveRegion="polite">
      {msgs.slice(-4).map((m) =>
        m.from === 'you' ? (
          <View key={m.id} style={s.you}>
            <Text style={s.youText}>{m.text}</Text>
          </View>
        ) : (
          <View key={m.id} style={s.agent}>
            <Text style={type.body}>{m.text}</Text>
            {m.result?.changed && !m.done && <Changes before={holds} after={m.result.holdings} name={name} />}
            {/* When it couldn't do exactly what was asked, the other way to get there, one tap away. */}
            {m.result?.offer && !m.done && (
              <Pressable onPress={() => { close(m.id); ask(m.result!.offer); }} accessibilityRole="button" accessibilityLabel={`Ask: ${m.result.offer}`} style={({ pressed }) => [s.try, { alignSelf: 'flex-start' }, pressed && s.tryPressed]}>
                <Text style={s.tryText}>{m.result.offer}</Text>
              </Pressable>
            )}
            {m.result?.changed && !m.done && (
              <View style={s.actions}>
                <Button label="Not now" variant="secondary" style={s.action} onPress={() => close(m.id)} />
                <Button
                  label="Apply"
                  style={s.action}
                  onPress={() => {
                    onApply(m.result!.holdings, m.result!.done ?? m.result!.asked);
                    close(m.id);
                    setMsgs((x) => [...x, { id: ++seq.current, from: 'agent', text: 'Done. I’ll keep it at the new mix.', done: true }]);
                  }}
                />
              </View>
            )}
          </View>
        ),
      )}
      {typing && (
        <View style={[s.agent, { alignSelf: 'flex-start' }]} accessibilityLabel="The agent is typing">
          <Text style={[type.small, { letterSpacing: 2 }]}>• • •</Text>
        </View>
      )}
      </View>

      <View style={[s.box, focused && s.boxFocused]}>
        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={() => ask()}
          placeholder="Ask the agent to change the mix"
          placeholderTextColor={colors.muted}
          returnKeyType="send"
          style={s.input}
          accessibilityLabel="Ask the agent to change this call"
        />
        <Pressable onPress={() => ask()} disabled={!canSend} hitSlop={6} accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !canSend }} style={({ pressed }) => [s.send, !canSend && s.sendOff, pressed && canSend && s.pressed]}>
          <Icon name="arrow-right" size={16} color={colors.onPrimary} />
        </Pressable>
      </View>

      {msgs.length === 0 && (
        <View style={s.tries}>
          {suggestions(take.portfolio.holdings).map((t) => (
            <Pressable key={t} onPress={() => ask(t)} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="button" accessibilityLabel={`Ask: ${t}`} style={({ pressed }) => [s.try, pressed && s.tryPressed]}>
              <Text style={[s.tryText, oneLine]} numberOfLines={1}>{t}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function Changes({ before, after, name }: { before: Holding[]; after: Holding[]; name: (id: string) => string }) {
  const rows = [...after.map((h) => h.assetId), ...before.map((h) => h.assetId)]
    .filter((id, i, all) => all.indexOf(id) === i)
    .map((id) => ({ id, from: before.find((h) => h.assetId === id)?.weight ?? 0, to: after.find((h) => h.assetId === id)?.weight ?? 0 }))
    .filter((c) => c.from !== c.to);
  return (
    <View style={s.changes}>
      {rows.map((c, i) => (
        <View key={c.id} style={[s.change, i > 0 && s.changeLine]} accessible accessibilityLabel={`${name(c.id)}, ${c.from}% to ${c.to}%`}>
          <Text style={[s.changeName, oneLine]} numberOfLines={1}>{name(c.id)}</Text>
          <Text style={[s.num, s.from]}>{c.from}%</Text>
          <Icon name="arrow-right" size={12} color={colors.faint} />
          <Text style={[s.num, s.to, { color: c.to > c.from ? colors.gain : colors.loss }]}>{c.to}%</Text>
        </View>
      ))}
    </View>
  );
}

/** A small status dot: teal while the agent is on, grey when off. No glow or animation. */
export function Pulse({ on }: { on: boolean }) {
  return (
    <View style={s.pulseWrap}>
      <View style={[s.pulseDot, { backgroundColor: on ? colors.brandBright : colors.faint }]} />
    </View>
  );
}

/**
 * Last check and the run log. Signed in: from the API. Demo: a sample
 * built from the call's own holdings on the same half-hour schedule (demo builds only).
 */
function useAgentStatus(take: Take) {
  const alerts = useAlerts();
  const real = alerts.real ? alerts.status[take.id] : undefined;
  const live = useLivePrices();
  return useMemo(() => {
    const every = EVERY_MIN * 60_000;
    const now = Date.now();
    if (alerts.real) return { lastRunAt: real?.lastRunAt ?? null, log: real?.log ?? [] };
    // No server and no sample content: nothing has run yet, so show no runs.
    if (!DEMO_CONTENT) return { lastRunAt: null, log: [] };
    const last = Math.floor(now / every) * every;
    // A call made since the last half-hour run hasn't been checked yet.
    if (last < Date.parse(take.createdAt)) return { lastRunAt: null, log: [] };
    // The same drift What it holds shows: each holding's weight today against its target.
    const drift = take.side === 'short' ? [] : take.portfolio.holdings
      .filter((h) => !h.assetId.startsWith('pm-'))
      .map((h) => ({ h, off: Math.round(currentWeight(take, h.assetId, live)) - h.weight }))
      .sort((x, y) => Math.abs(y.off) - Math.abs(x.off));
    const worst = drift[0];
    const steady = `Everything is within ${DRIFT_PTS} pts of your mix, so no trade.`;
    const latest = worst && Math.abs(worst.off) >= DRIFT_PTS
      ? `${assetById(worst.h.assetId)?.name ?? 'A holding'} is ${Math.abs(worst.off)} pts ${worst.off > 0 ? 'over' : 'under'} its target. The agent will ${worst.off > 0 ? 'trim it' : 'top it up'} at its next check (within ${EVERY_MIN} min).`
      : steady;
    const log = [0, 1, 2].map((i) => ({ at: new Date(last - i * every).toISOString(), text: i === 0 ? latest : steady }));
    return { lastRunAt: new Date(last).toISOString(), log };
  }, [alerts.real, real, take, live]);
}

function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

const s = StyleSheet.create({
  panel: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, overflow: 'hidden' },
  body: { gap: space.md, padding: space.lg },
  guard: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg, borderTopWidth: 1, borderTopColor: colors.line },
  guardTitle: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  edit: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accent },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 22, color: colors.ink },
  switch: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: colors.lineStrong, justifyContent: 'center' },
  switchOn: { backgroundColor: colors.accent },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.white },
  knobOn: { alignSelf: 'flex-end' },
  pulseWrap: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  pulseDot: { width: 8, height: 8, borderRadius: 4 },
  you: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.ink, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 9 },
  youText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.onPrimary },
  agent: { alignSelf: 'stretch', gap: space.sm, backgroundColor: colors.fill, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  box: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 48, paddingLeft: space.lg, paddingRight: 6, borderRadius: 24, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  // Focused: the edge takes the accent, so you can see where you're typing.
  boxFocused: { borderColor: colors.accent },
  input: { flex: 1, alignSelf: 'stretch', fontFamily: fonts.body, fontSize: 15, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  sendOff: { backgroundColor: colors.faint },
  pressed: { transform: [{ scale: 0.96 }] },
  tries: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  try: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.fill },
  tryPressed: { backgroundColor: colors.line, transform: [{ scale: 0.96 }] },
  tryText: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.ink },
  changes: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 },
  changeLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  changeName: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20, color: colors.ink },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right', minWidth: 36 },
  from: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted },
  to: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1, height: 44, borderRadius: radius.md },
});
