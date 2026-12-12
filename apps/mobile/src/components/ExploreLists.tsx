import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Asset, Take } from '@called-it/shared';
import { AssetLogo, CallLogo } from './AssetLogo';
import { Avatar, Verdict } from './ui';
import { takeTitle } from '@/lib/themes';
import { believePct } from '@/lib/topics';
import { gainPct } from '@/lib/format';
import { makerRecord, recordLabel } from '@/lib/rewards';
import { colors, fonts, radius, space, oneLine, row } from '@/lib/theme';

/**
 * Explore's lists: one quiet bordered box per section, compact rows inside, every row
 * opens something. Numbers sit on the right; one line of context under each title.
 */

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`;
const tone = (n: number) => (n >= 0 ? colors.gain : colors.loss);
const monthYear = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

/** The box a list sits in. */
export function ListCard({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

function Row({ first, onPress, label, children }: { first: boolean; onPress: () => void; label: string; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.row, !first && s.line, pressed && s.pressed]}>
      {children}
    </Pressable>
  );
}

/** Calls: return since called, and how many people back it. */
export function CallRows({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  return (
    <ListCard>
      {takes.map((t, i) => {
        const g = gainPct(t.investedUsd, t.valueUsd);
        const back = believePct(t);
        return (
          <Row key={t.id} first={i === 0} onPress={() => onOpen(t)} label={`${takeTitle(t)}, @${t.authorHandle}, ${signed(g)} since called, ${back}% back it`}>
            <CallLogo take={t} size={30} />
            <View style={s.mid}>
              <Text style={[s.title, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
              <Text style={[s.sub, oneLine]} numberOfLines={1}>@{t.authorHandle} · ends {monthYear(t.resolvesAt)}</Text>
            </View>
            <View style={s.right}>
              <Text style={[s.num, { color: tone(g) }]}>{signed(g)}</Text>
              <Text style={s.sub}>{back}% back</Text>
            </View>
          </Row>
        );
      })}
    </ListCard>
  );
}

/** Settled calls: the verdict, and how they did against the S&P 500 when we know it. */
export function SettledRows({ takes, onOpen }: { takes: Take[]; onOpen: (t: Take) => void }) {
  return (
    <ListCard>
      {takes.map((t, i) => {
        const g = gainPct(t.investedUsd, t.valueUsd);
        const called = t.status === 'called';
        const vs = typeof t.marketPct === 'number' ? g - t.marketPct : null;
        const vsText = vs === null ? null : `${vs >= 0 ? 'beat' : 'trailed'} the S&P by ${Math.abs(Math.round(vs))} pts`;
        return (
          <Row key={t.id} first={i === 0} onPress={() => onOpen(t)} label={`${takeTitle(t)}, ${called ? 'called it' : 'missed'}, ${signed(g)}${vsText ? `, ${vsText}` : ''}`}>
            <View style={s.mid}>
              <Text style={[s.title, oneLine]} numberOfLines={1}>{takeTitle(t)}</Text>
              <Text style={[s.sub, oneLine]} numberOfLines={1}>@{t.authorHandle}{vsText ? ` · ${vsText}` : ''}</Text>
            </View>
            <View style={s.right}>
              <Text style={[s.num, { color: tone(g) }]}>{signed(g)}</Text>
              <Verdict called={called} style={{ fontSize: 12, lineHeight: 16 }} />
            </View>
          </Row>
        );
      })}
    </ListCard>
  );
}

/** People, for search: handle and their record. */
export function PeopleRows({ handles, onOpen }: { handles: string[]; onOpen: (handle: string) => void }) {
  return (
    <ListCard>
      {handles.map((h, i) => {
        const rec = recordLabel(makerRecord(h));
        return (
          <Row key={h} first={i === 0} onPress={() => onOpen(h)} label={`@${h}, ${rec}`}>
            <Avatar name={h} size={30} />
            <View style={s.mid}>
              <Text style={[s.title, oneLine]} numberOfLines={1}>@{h}</Text>
              <Text style={[s.sub, oneLine]} numberOfLines={1}>{rec}</Text>
            </View>
          </Row>
        );
      })}
    </ListCard>
  );
}

/** Markets: today's move; tapping one starts a call about it. */
export function AssetRows({ assets, onPick }: { assets: Asset[]; onPick: (a: Asset) => void }) {
  return (
    <ListCard>
      {assets.map((a, i) => {
        const pred = a.class === 'Prediction';
        return (
          <Row key={a.id} first={i === 0} onPress={() => onPick(a)} label={`${a.name}, ${pred ? `${Math.round(a.price * 100)}% chance` : `${signed(a.change24h)} today`}. Make a call`}>
            <AssetLogo id={a.id} size={30} />
            <View style={s.mid}>
              <Text style={[s.title, oneLine]} numberOfLines={1}>{a.name}</Text>
              <Text style={[s.sub, oneLine]} numberOfLines={1}>{pred ? 'Prediction' : a.symbol}</Text>
            </View>
            <View style={s.right}>
              {pred ? (
                <Text style={[s.num, { color: colors.ink }]}>{Math.round(a.price * 100)}%</Text>
              ) : (
                <Text style={[s.num, { color: tone(a.change24h) }]}>{signed(a.change24h)}</Text>
              )}
              <Text style={s.sub}>{pred ? 'chance' : 'today'}</Text>
            </View>
          </Row>
        );
      })}
    </ListCard>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, ...row.twoLine },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  pressed: { opacity: 0.6 },
  mid: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, color: colors.ink },
  sub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  right: { alignItems: 'flex-end', gap: 2, flexShrink: 0 },
  num: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
});
