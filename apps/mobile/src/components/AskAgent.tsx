import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ASSETS, DRIFT_PTS, adjustBasket, assetById, type Adjustment, type Holding, type Take } from '@called-it/shared';
import { Button } from './ui';
import { Icon } from './Icon';
import { guardrailSummary } from './Guardrails';
import { useMarkets } from '@/lib/markets';
import { useAlerts } from '@/lib/alerts';
import { useStore } from '@/state/store';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';

const TRY = ['Less crypto', 'Add gold', 'Make it safer'];
const EVERY_MIN = 30;

type Msg = { id: number; from: 'you' | 'agent'; text: string; result?: Adjustment & { asked: string }; done?: boolean };

/**
 * The agent on your own call: whether it's watching, when it last looked and what it
 * saw, and a chat to change the call ("less crypto", "add gold"). Chat replies are
 * rule-based (adjustBasket) and nothing changes until you tap Apply.
 */
export function AskAgent({ take, onApply }: { take: Take; onApply: (holdings: Holding[], note: string) => void }) {
  const { setTakeAutopilot } = useStore();
  const on = take.autopilot.enabled;
  const status = useAgentStatus(take);

  return (
    <View style={s.panel}>
      <View style={s.head}>
        <Pulse on={on} />
        <View style={{ flex: 1 }}>
          <Text style={s.title} accessibilityRole="header">Agent</Text>
          <Text style={[type.small, oneLine]} numberOfLines={1}>
            {on ? (status.lastRunAt ? `Checked ${ago(status.lastRunAt)} · next in ${until(status.nextRunAt)}` : 'First check within 30 min') : 'Off'}
          </Text>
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

      {on && status.log.length > 0 && (
        <View style={s.log}>
          {status.log.slice(0, 3).map((l, i) => (
            <View key={l.at + i} style={s.logRow}>
              <Text style={s.logTime}>{ago(l.at, true)}</Text>
              <Text style={s.logText}>{l.text}</Text>
            </View>
          ))}
        </View>
      )}

      {on && status.waiting && (
        <Pressable onPress={() => router.navigate('/activity')} accessibilityRole="button" style={({ pressed }) => [s.waiting, pressed && { opacity: 0.8 }]}>
          <Text style={[type.body, { flex: 1, fontSize: 14, color: colors.accent }]}>A change is waiting for your OK</Text>
          <Icon name="chevron-right" size={16} color={colors.accent} />
        </Pressable>
      )}

      <Chat take={take} onApply={onApply} />

      {on && (
        <Pressable onPress={() => router.push('/agent')} accessibilityRole="link" hitSlop={6}>
          <Text style={[type.small, { fontSize: 12 }]}>{guardrailSummary(take.autopilot)}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Chat({ take, onApply }: { take: Take; onApply: (holdings: Holding[], note: string) => void }) {
  const markets = useMarkets();
  const allowlist = useMemo(() => {
    const live = markets ?? [];
    return [...live, ...ASSETS.filter((a) => !live.some((m) => m.id === a.id))];
  }, [markets]);
  const name = (id: string) => allowlist.find((a) => a.id === id)?.name ?? assetById(id)?.name ?? id;
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const seq = useRef(0);

  const ask = (q = text) => {
    const asked = q.trim();
    if (!asked || typing) return;
    setText('');
    setMsgs((m) => [...m.map((x) => ({ ...x, done: true })), { id: ++seq.current, from: 'you', text: asked }]);
    setTyping(true);
    // A short beat before the reply, so it reads as an answer rather than a form result.
    setTimeout(() => {
      const r = adjustBasket(asked, take.portfolio.holdings, allowlist, { neverBuy: take.autopilot.neverBuy });
      setMsgs((m) => [...m, { id: ++seq.current, from: 'agent', text: r.reply, result: { ...r, asked } }]);
      setTyping(false);
    }, 650);
  };

  const close = (id: number) => setMsgs((m) => m.map((x) => (x.id === id ? { ...x, done: true } : x)));
  const canSend = !!text.trim() && !typing;

  return (
    <View style={{ gap: space.sm }}>
      {msgs.slice(-4).map((m) =>
        m.from === 'you' ? (
          <View key={m.id} style={s.you}>
            <Text style={s.youText}>{m.text}</Text>
          </View>
        ) : (
          <View key={m.id} style={s.agent} accessibilityLiveRegion="polite">
            <Text style={type.body}>{m.text}</Text>
            {m.result?.changed && <Changes before={take.portfolio.holdings} after={m.result.holdings} name={name} />}
            {m.result?.changed && !m.done && (
              <View style={s.actions}>
                <Button label="Not now" variant="secondary" style={s.action} onPress={() => close(m.id)} />
                <Button
                  label="Apply"
                  style={s.action}
                  onPress={() => {
                    onApply(m.result!.holdings, m.result!.asked);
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

      <View style={s.box}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => ask()}
          placeholder="Ask the agent… less crypto, add gold"
          placeholderTextColor={colors.muted}
          returnKeyType="send"
          style={s.input}
          accessibilityLabel="Ask the agent to change this call"
        />
        <Pressable onPress={() => ask()} disabled={!canSend} hitSlop={6} accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !canSend }} style={({ pressed }) => [s.send, !canSend && s.sendOff, pressed && canSend && s.pressed]}>
          <Icon name="arrow-right" size={16} color={colors.white} />
        </Pressable>
      </View>

      {msgs.length === 0 && (
        <View style={s.tries}>
          {TRY.map((t) => (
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

/** A soft breathing dot while the agent is on. Still when off or when motion is reduced. */
export function Pulse({ on }: { on: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    let loop: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((reduce) => {
        if (reduce) return;
        loop = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 1100, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 1100, useNativeDriver: true })]));
        loop.start();
      })
      .catch(() => {});
    return () => loop?.stop();
  }, [on, v]);
  return (
    <View style={s.pulseWrap}>
      {on && <Animated.View style={[s.pulseRing, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) }] }]} />}
      <View style={[s.pulseDot, { backgroundColor: on ? colors.brandBright : colors.faint }]} />
    </View>
  );
}

/**
 * Last check, next check and the run log. Signed in: from the API. Demo: a sample
 * built from the call's own holdings on the same half-hour schedule.
 */
function useAgentStatus(take: Take) {
  const alerts = useAlerts();
  const real = alerts.real ? alerts.status[take.id] : undefined;
  return useMemo(() => {
    const every = EVERY_MIN * 60_000;
    const now = Date.now();
    const next = new Date(Math.ceil(now / every) * every).toISOString();
    if (alerts.real) return { lastRunAt: real?.lastRunAt ?? null, nextRunAt: real?.nextRunAt ?? next, log: real?.log ?? [], waiting: Boolean(real?.waiting) };
    const last = Math.floor(now / every) * every;
    const hs = take.portfolio.holdings.filter((h) => !h.assetId.startsWith('pm-'));
    const log = [0, 1, 2].map((i) => {
      const h = hs[(i * 2) % Math.max(1, hs.length)];
      const off = ((take.id.length * 7 + i * 13) % 40) / 10;
      const nm = assetById(h?.assetId ?? '')?.name ?? 'A holding';
      return { at: new Date(last - i * every).toISOString(), text: `Checked ${take.portfolio.holdings.length} holdings. ${nm} is ${i % 2 ? '−' : '+'}${off.toFixed(1)} pts off your mix; acts at ${DRIFT_PTS}.` };
    });
    return { lastRunAt: new Date(last).toISOString(), nextRunAt: next, log, waiting: false };
  }, [alerts.real, real, take.id, take.portfolio.holdings]);
}

function ago(iso: string, short = false): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return short ? 'now' : 'just now';
  if (m < 60) return short ? `${m}m` : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return short ? `${h}h` : `${h}h ago`;
  const d = Math.round(h / 24);
  return short ? `${d}d` : `${d}d ago`;
}
function until(iso: string): string {
  const m = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
  return `${m} min`;
}

const s = StyleSheet.create({
  panel: { gap: space.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 22, color: colors.ink },
  switch: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: colors.lineStrong, justifyContent: 'center' },
  switchOn: { backgroundColor: colors.accent },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.white },
  knobOn: { alignSelf: 'flex-end' },
  pulseWrap: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  pulseRing: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: colors.brandBright },
  pulseDot: { width: 8, height: 8, borderRadius: 4 },
  log: { gap: 6, borderLeftWidth: 2, borderLeftColor: colors.line, paddingLeft: space.md },
  logRow: { flexDirection: 'row', gap: space.sm },
  logTime: { width: 30, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 18, color: colors.faint, fontVariant: ['tabular-nums'] },
  logText: { flex: 1, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  you: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.ink, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 9 },
  youText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.white },
  agent: { alignSelf: 'stretch', gap: space.sm, backgroundColor: colors.fill, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  box: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 48, paddingLeft: space.lg, paddingRight: 6, borderRadius: 24, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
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
  action: { flex: 1, height: 40 },
});
