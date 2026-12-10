import { router } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { assetById, type Asset, type Take } from '@called-it/shared';
import { Avatar, Group, MiniButton, Row, Verdict } from './ui';
import { AssetLogo, LogoStack, CallLogo } from './AssetLogo';
import { Icon } from './Icon';
import { useStore } from '@/state/store';
import { useBelieve } from '@/lib/useBelieve';
import { useDoubt } from '@/lib/useDoubt';
import { makerRecord, recordLabel } from '@/lib/rewards';
import { callProgress } from '@/lib/topics';
import { takeTitle } from '@/lib/themes';
import { addedToday, gainPct, shortDate, usd } from '@/lib/format';
import { makerOf, settlesIn, verdictOf, vsShort } from '@/lib/perf';
import { readView, useAllReads } from '@/lib/newsReads';
import { ReadDot } from './NewsRead';
import { colors, fonts, oneLine, space, type, gainTone } from '@/lib/theme';

/** Shared lists of calls, people's calls and markets, used on Home, Explore, Profile and Watchlist. */

/** "+8.6%", "−2.1%", and a plain "0.0%" when it rounds to nothing. `d` is decimal places. */
export const signed = (g: number, d = 1) => (Math.abs(g) < 0.5 * 10 ** -d ? `${(0).toFixed(d)}%` : `${g > 0 ? '+' : '−'}${Math.abs(g).toFixed(d)}%`);
const open = (t: Take) => router.push(`/take/${t.id}`);
const ago = (iso: string) => {
  const h = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 3600000));
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
};

export function SectionHead({ title, link, onLink }: { title: string; link?: string; onLink?: () => void }) {
  return (
    <View style={s.head}>
      <Text style={type.section} accessibilityRole="header">{title}</Text>
      {link && onLink ? (
        <Pressable onPress={onLink} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }} accessibilityRole="link">
          <Text style={s.link}>{link}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "Settles in 5 days" once a live call is within two weeks of its date. */
const endsLabel = (t: Take) => {
  const d = settlesIn(t);
  return d > 14 ? null : d === 0 ? 'Settles today' : d === 1 ? 'Settles tomorrow' : `Settles in ${d} days`;
};

/** "66 days left" for a live call (the last two weeks say "Settles in N days" instead). */
const leftLabel = (day: number, total: number) => { const n = total - day; return n === 1 ? '1 day left' : `${n} days left`; };

/** Your own calls: the call's logos, the title, how it's doing, and a hairline of time passed. `publicView` leaves out dollar amounts (Profile: what others see). */
export function MyCalls({ takes, publicView }: { takes: Take[]; publicView?: boolean }) {
  const store = useStore();
  const all = [...store.takes, ...store.trending, ...store.resolved, ...Object.values(store.remote)];
  const reads = new Map(useAllReads().map((r) => [r.take.id, r.read.status]));
  return (
    <Group>
      {takes.map((t, i) => {
        const tg = gainPct(t.investedUsd, t.valueUsd);
        const p = callProgress(t);
        const left = leftLabel(p.day, p.total);
        const done = t.status !== 'live';
        // Live and settled share one list; a quiet label marks where settled ones start.
        const firstSettled = done && i > 0 && takes[i - 1].status === 'live';
        const status = !done ? reads.get(t.id) : undefined;
        // For a doubt the maker's read is the other way round: their "on track" is bad for you.
        const view = status ? readView(status, t.side === 'short') : null;
        const word = view?.label ?? null;
        const dotStatus = view?.dot;
        const meta = done
          ? t.sold ? `Sold ${shortDate(t.resolvesAt)}${publicView ? '' : ` · ${usd(t.valueUsd, { cents: false })}`}` : vsShort(t) ? `Settled, ${vsShort(t)}` : publicView ? 'Settled' : `Settled · ${usd(t.valueUsd, { cents: false })}`
          : t.side === 'short'
            ? `Doubting @${makerOf(t, all)}`
            : t.copiedFromId ? `Backing @${makerOf(t, all)} · ${endsLabel(t) ?? left}${publicView ? '' : ` · ${usd(t.valueUsd, { cents: true })}`}` : `${endsLabel(t) ?? left}${publicView ? '' : ` · ${usd(t.valueUsd, { cents: true })}`}`;
        const tone = done ? (t.sold ? colors.muted : verdictOf(t) ? colors.gain : colors.loss) : Math.abs(tg) < 0.05 ? colors.muted : tg > 0 ? colors.accent : colors.loss;
        return (
          <Fragment key={t.id}>
          {firstSettled && <Text style={s.groupLabel} accessibilityRole="header">Settled</Text>}
          <Row first={i === 0 || firstSettled} onPress={() => open(t)} accessibilityLabel={`${takeTitle(t)}, ${publicView ? '' : `${usd(t.valueUsd, { cents: true })}, `}${signed(tg)}${word ? `, ${word}` : ''}`}>
            <CallLogo take={t} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.title} numberOfLines={1}>{takeTitle(t)}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                {dotStatus ? <ReadDot status={dotStatus} size={6} /> : null}
                <Text style={[type.meta, oneLine, s.num, { flexShrink: 1 }]} numberOfLines={1}>{word ? `${word} · ` : ''}{meta}</Text>
              </View>
              {/* Time passed since the call was made, as a hairline under the line above. */}
              {!done ? (
                <View style={s.track} accessibilityLabel={`Day ${p.day} of ${p.total}`}>
                  <View style={[s.passed, { width: `${Math.round((p.day / p.total) * 100)}%`, backgroundColor: tone }]} />
                </View>
              ) : null}
            </View>
            {done ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Verdict called={Boolean(verdictOf(t))} sold={t.sold} style={s.value} />
                <Text style={[type.meta, s.num]}>{signed(tg)}</Text>
              </View>
            ) : (
              <Text style={[s.value, { color: gainTone(tg) }]}>{signed(tg)}</Text>
            )}
          </Row>
          </Fragment>
        );
      })}
    </Group>
  );
}

/** Someone else's calls, compact: their picture, the call, who made it, and how it's doing. */
/** Other people's calls as rows. `meta` replaces the second line (the Watchlist shows time left and the change since added). */
export function OtherCalls({ takes, meta, logo, caption }: { takes: Take[]; meta?: (t: Take) => string; /** Lead with the call's logo instead of the maker's face (on the maker's own page). */ logo?: boolean; /** What a live call's % is measured from, under it ("since called"). */ caption?: string }) {
  return (
    <Group>
      {takes.map((t, i) => {
        const tg = gainPct(t.investedUsd, t.valueUsd);
        const done = t.status !== 'live';
        return (
          <Row key={t.id} first={i === 0} onPress={() => open(t)} accessibilityLabel={`@${t.authorHandle}: ${takeTitle(t)}, ${signed(tg)}`}>
            {logo ? <CallLogo take={t} size={34} /> : <Avatar name={t.authorHandle} size={34} />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.title} numberOfLines={1}>{takeTitle(t)}</Text>
              <Text style={[type.meta, oneLine, s.num]} numberOfLines={1}>{meta ? meta(t) : done && vsShort(t) ? `@${t.authorHandle} · ${vsShort(t)}` : `@${t.authorHandle} · ${t.copies.toLocaleString()} backing`}</Text>
            </View>
            {done ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[s.value, { color: verdictOf(t) ? colors.gain : colors.loss }]}>{verdictOf(t) ? 'Called it' : 'Missed'}</Text>
                <Text style={[type.meta, s.num]}>{signed(tg)}</Text>
              </View>
            ) : (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[s.value, { color: gainTone(tg) }]}>{signed(tg)}</Text>
                {caption ? <Text style={type.meta}>{caption}</Text> : null}
              </View>
            )}
          </Row>
        );
      })}
    </Group>
  );
}

/** A post-sized card for one person's call, with Back and Doubt. */
export function CallPost({ take: t, first }: { take: Take; first?: boolean }) {
  const believe = useBelieve();
  const doubtIt = useDoubt();
  const tg = gainPct(t.investedUsd, t.valueUsd);
  const doubt = () => doubtIt(t);
  return (
    <View style={[s.post, !first && s.divider]}>
      <Pressable onPress={() => open(t)} accessibilityRole="button" accessibilityLabel={`@${t.authorHandle}: ${takeTitle(t)}, ${signed(tg)}`} style={({ pressed }) => pressed && { opacity: 0.7 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar name={t.authorHandle} size={34} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.label, oneLine, { color: colors.ink, fontFamily: fonts.bodySemi }]} numberOfLines={1}>
              @{t.authorHandle} <Text style={{ color: colors.faint, fontFamily: fonts.body }}>· {ago(t.createdAt)}</Text>
            </Text>
            <Text style={type.meta}>{recordLabel(makerRecord(t.authorHandle))}</Text>
          </View>
          <Text style={[s.value, { color: gainTone(tg) }]}>{signed(tg)}</Text>
        </View>
        <Text style={[s.postTitle, { marginTop: space.md }]} numberOfLines={2}>{takeTitle(t)}</Text>
        <Text style={[type.small, { marginTop: 4 }]} numberOfLines={2}>{t.portfolio.thesis}</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md }}>
        <LogoStack ids={t.portfolio.holdings.filter((h) => h.assetId !== 'usd').map((h) => h.assetId)} size={20} max={3} ring={colors.card} />
        <Text style={[type.meta, s.num, { flex: 1, marginLeft: space.sm }]}>{t.copies.toLocaleString()} backing</Text>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <MiniButton tone="soft" label="Back" onPress={() => believe(t)} />
          <MiniButton label="Doubt" onPress={doubt} />
        </View>
      </View>
    </View>
  );
}

export function CallPosts({ takes }: { takes: Take[] }) {
  return <Group>{takes.map((t, i) => <CallPost key={t.id} take={t} first={i === 0} />)}</Group>;
}

const price = (p: number) => (p >= 1000 ? `$${p.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : p >= 1 ? `$${p.toFixed(2)}` : `$${p.toPrecision(3)}`);

/** Markets with today's move and a star for the watchlist. Live prices when we have them. */
export function WatchedMarkets({ ids, live }: { ids: string[]; live?: Asset[] | null }) {
  const { toggleWatchAsset, watchingAssets } = useStore();
  return (
    <Group>
      {ids.map((id, i) => {
        const a = live?.find((x) => x.id === id) ?? assetById(id);
        if (!a) return null;
        const known = typeof a.change24h === 'number' && Number.isFinite(a.change24h);
        const up = known && a.change24h >= 0;
        // A yes/no market reads as a chance, not a price: 71% chance, +0.6 pts today.
        const market = a.class === 'Prediction';
        const pts = known ? a.price * a.change24h : 0;
        return (
          <View key={id} style={[s.mrow, i > 0 && s.divider]}>
            <Pressable
              onPress={() => router.push(`/asset/${encodeURIComponent(a.id)}`)}
              accessibilityRole="button"
              accessibilityLabel={`${a.name}, ${price(a.price)}. Open`}
              style={({ pressed }) => [s.mmain, pressed && { opacity: 0.7 }]}
            >
              <AssetLogo id={a.id} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.title, !market && oneLine]} numberOfLines={market ? 2 : 1}>{a.name}</Text>
                <Text style={[type.meta, oneLine, s.num]} numberOfLines={1}>{a.symbol}{(() => {
                  const w = watchingAssets[id];
                  if (!w) return '';
                  if (addedToday(w.at)) return ' · added today';
                  if (!w.mark || !a.price) return '';
                  return ` · ${signed((a.price / w.mark - 1) * 100)} since added`;
                })()}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[s.value, { color: colors.ink }]}>{market ? `${Math.round(a.price * 100)}% chance` : price(a.price)}</Text>
                <Text style={[type.meta, s.num, { color: !known ? colors.muted : market ? gainTone(pts) : up ? colors.gain : colors.loss }]}>{!known ? '—' : market ? `${Math.abs(pts) < 0.05 ? '0.0' : `${pts > 0 ? '+' : '−'}${Math.abs(pts).toFixed(1)}`} pts today` : signed(a.change24h)}</Text>
              </View>
            </Pressable>
            <Pressable onPress={() => toggleWatchAsset(id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={watchingAssets[id] ? `Remove ${a.name} from watchlist` : `Add ${a.name} to watchlist`} accessibilityState={{ selected: Boolean(watchingAssets[id]) }} style={({ pressed }) => [s.star, pressed && { opacity: 0.6 }]}>
              <Icon name="star" size={18} color={watchingAssets[id] ? colors.accent : colors.faint} weight={watchingAssets[id] ? 'fill' : 'regular'} />
            </Pressable>
          </View>
        );
      })}
    </Group>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.md },
  link: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  title: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  value: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 21, fontVariant: ['tabular-nums'] },
  num: { fontVariant: ['tabular-nums'] },
  track: { height: 2, borderRadius: 1, backgroundColor: colors.line, marginTop: 6, overflow: 'hidden' },
  passed: { height: 2, borderRadius: 1, opacity: 0.7 },
  post: { padding: space.lg },
  postTitle: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23, letterSpacing: -0.2, color: colors.ink },
  mrow: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg },
  mmain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12, minWidth: 0 },
  star: { width: 52, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  groupLabel: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.muted, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 2 },
});
