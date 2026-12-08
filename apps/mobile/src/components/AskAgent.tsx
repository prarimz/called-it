import { useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, router } from 'expo-router';
import { ASSETS, DRIFT_PTS, adjustBasket, assetById, type Adjustment, type Holding, type Take } from '@called-it/shared';
import { Button } from './ui';
import { Icon } from './Icon';
import { guardrailSummary } from './Guardrails';
import { LiveClock, StepRail, TimelineStrip, agentCard } from './AgentTimeline';
import { useMarkets } from '@/lib/markets';
import { useAlerts } from '@/lib/alerts';
import type { AgentNews, AgentStatus } from '@/lib/sync';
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
/** split: desktop, the chat sits beside the timeline inside the card. Otherwise it goes under it. */
export function AskAgent({ take, onApply, split = false }: { take: Take; onApply: (holdings: Holding[], note: string) => void; split?: boolean }) {
  const { setTakeAutopilot } = useStore();
  const on = take.autopilot.enabled;
  const status = useAgentStatus(take);

  const holdings = take.portfolio.holdings.length;
  const next = new Date(status.nextRunAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const current = !on
    ? { title: 'Agent is off', sub: 'Turn it on to watch this call', live: false }
    : status.waiting
      ? { title: 'Waiting for your OK', sub: `A change is ready · next check ${next}`, live: true }
      : { title: `Watching ${holdings} holdings`, sub: `Next check ${next}`, live: true };
  const toggle = () => setTakeAutopilot(take.id, { ...take.autopilot, enabled: !on });

  return (
    <View style={{ gap: space.md }}>
      {on && <TimelineStrip take={take} log={status.log} />}

      <View style={s.activity}>
        <View style={s.head}>
          <Text style={[type.section, { flex: 1 }]} accessibilityRole="header">Agent</Text>
          {on ? <LiveClock /> : null}
        </View>

        {split ? (
          <View style={s.split}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <StepRail take={take} log={on ? status.log : []} current={current} />
            </View>
            <View style={s.splitAsk}>
              <Text style={s.askLabel} accessibilityRole="header">Ask the agent</Text>
              <Chat take={take} onApply={onApply} />
            </View>
          </View>
        ) : (
          <StepRail take={take} log={on ? status.log : []} current={current} />
        )}

        {on && status.news && <NewsRead news={status.news} record={status.record} />}

        {on && status.waiting && (
          <Pressable onPress={() => router.navigate('/activity')} accessibilityRole="button" style={({ pressed }) => [s.waiting, pressed && { opacity: 0.8 }]}>
            <Text style={[type.body, { flex: 1, color: colors.accent }]}>Review the change</Text>
            <Icon name="chevron-right" size={16} color={colors.accent} />
          </Pressable>
        )}

        {/* Phone: talk to it under the timeline, in the same card. */}
        {!split && (
          <View style={s.ask}>
            <Text style={s.askLabel} accessibilityRole="header">Ask the agent</Text>
            <Chat take={take} onApply={onApply} />
          </View>
        )}

        {/* Quiet footer: what it's allowed to do, and on/off. */}
        <View style={s.foot}>
          <Link href={{ pathname: '/take/settings', params: { id: take.id } }} asChild>
            <Pressable hitSlop={6} style={({ pressed }) => [{ flex: 1, minWidth: 0 }, pressed && { opacity: 0.6 }]}>
              <Text style={[type.small, oneLine, s.footSummary]} numberOfLines={1} accessibilityLabel={`Agent settings: ${on ? guardrailSummary(take.autopilot) : 'off'}`}>{on ? guardrailSummary(take.autopilot) : 'Off'}</Text>
            </Pressable>
          </Link>
          <Pressable onPress={toggle} accessibilityRole="button" hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.6 }}>
            <Text style={[s.footLink, !on && { color: colors.accent }]}>{on ? 'Pause' : 'Turn on'}</Text>
          </Pressable>
        </View>
      </View>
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
      const r = adjustBasket(asked, take.portfolio.holdings, allowlist, { neverBuy: take.autopilot.neverBuy });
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
      </View>

      <View style={[s.box, focused && s.boxFocused]}>
        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={() => ask()}
          placeholder="Less crypto, add gold…"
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

const VERDICT: Record<AgentNews['status'], { label: string; color: string }> = {
  on_track: { label: 'On track', color: colors.gain },
  watching: { label: 'Mixed', color: colors.muted },
  at_risk: { label: 'At risk', color: colors.loss },
};

const site = (url: string) => {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
};

/** What the last news read found: a verdict, one line, and each finding with where it came from. */
function NewsRead({ news, record }: { news: AgentNews; record?: AgentStatus['record'] }) {
  const v = VERDICT[news.status];
  return (
    <View style={s.news}>
      <View style={s.newsHead}>
        <Text style={[s.verdict, { color: v.color }]}>{v.label}</Text>
        <Text style={type.small}>· news read {ago(news.at)}</Text>
      </View>
      <Text style={type.body}>{news.summary}</Text>
      {news.changed && (
        <View style={s.changed}>
          <Text style={s.changedLabel}>Since last read</Text>
          <Text style={s.changedText}>{news.changed}</Text>
        </View>
      )}
      <View style={{ gap: space.sm }}>
        {news.signals.map((g, i) => {
          const from = g.url ? site(g.url) : null;
          return (
            <View key={i} style={s.signal} accessible accessibilityLabel={`${g.good ? 'For' : 'Against'} the call: ${g.text}${from ? `, from ${from}` : ''}`}>
              <View style={s.signalMark}><Icon name={g.good ? 'chart-up' : 'trend-down'} size={12} color={g.good ? colors.gain : colors.loss} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.signalText}>{g.text}</Text>
                {from && (
                  <Pressable onPress={() => Linking.openURL(g.url!).catch(() => {})} accessibilityRole="link" accessibilityLabel={`Open source, ${from}`} hitSlop={6} style={({ pressed }) => [{ alignSelf: 'flex-start' }, pressed && { opacity: 0.6 }]}>
                    <Text style={s.source}>{from}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </View>
      {record && record.scored > 0 && (
        <Text style={type.small}>
          Its ideas so far: {record.helped} of {record.scored} beat keeping the old mix
        </Text>
      )}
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
    if (alerts.real) return { lastRunAt: real?.lastRunAt ?? null, nextRunAt: real?.nextRunAt ?? next, log: real?.log ?? [], waiting: Boolean(real?.waiting), news: real?.news ?? null, record: real?.record ?? null };
    const last = Math.floor(now / every) * every;
    const hs = take.portfolio.holdings.filter((h) => !h.assetId.startsWith('pm-'));
    const log = [0, 1, 2].map((i) => {
      const h = hs[(i * 2) % Math.max(1, hs.length)];
      const off = ((take.id.length * 7 + i * 13) % 40) / 10;
      const nm = assetById(h?.assetId ?? '')?.name ?? 'A holding';
      return { at: new Date(last - i * every).toISOString(), text: `Checked ${take.portfolio.holdings.length} holdings. ${nm} is ${i % 2 ? '−' : '+'}${off.toFixed(1)} pts off your mix; acts at ${DRIFT_PTS}.` };
    });
    return { lastRunAt: new Date(last).toISOString(), nextRunAt: next, log, waiting: false, news: null as AgentNews | null, record: null as AgentStatus['record'] };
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

const s = StyleSheet.create({
  activity: { ...agentCard, gap: space.lg },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  footLink: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  footSummary: { textDecorationLine: 'underline', textDecorationColor: colors.lineStrong },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xl },
  splitAsk: { flex: 1, minWidth: 0, gap: space.sm, paddingLeft: space.xl, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.line },
  ask: { gap: space.sm, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  askLabel: { ...type.label, color: colors.ink },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  news: { gap: space.sm, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  newsHead: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  verdict: { fontFamily: fonts.bodySemi, fontSize: 13 },
  changed: { gap: 2, paddingVertical: space.sm, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.fill },
  changedLabel: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, color: colors.muted },
  changedText: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.ink },
  signal: { flexDirection: 'row', gap: space.sm },
  signalMark: { marginTop: 3 },
  signalText: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: colors.ink },
  source: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.muted, textDecorationLine: 'underline' },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  you: { alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: colors.ink, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 9 },
  youText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.white },
  agent: { alignSelf: 'stretch', gap: space.sm, backgroundColor: colors.fill, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 10 },
  box: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 48, paddingLeft: space.lg, paddingRight: 6, borderRadius: 24, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  // Same 2px ink ring the app's other controls show on keyboard focus.
  boxFocused: { outlineStyle: 'solid', outlineWidth: 2, outlineColor: colors.ink, outlineOffset: 2 } as object,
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
