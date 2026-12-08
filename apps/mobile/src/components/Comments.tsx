import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import type { Take } from '@called-it/shared';
import { Avatar } from './ui';
import { ago } from './Markets';
import { useStore } from '@/state/store';
import { fetchComments, postComment, type CallComment } from '@/lib/comments';
import { isSignedInSync } from '@/lib/sync';
import { track } from '@/lib/telemetry';
import { colors, fonts, space, type, oneLine } from '@/lib/theme';

const MAX = 280;

/**
 * Comments under a call: backers and doubters argue it out. Signed in: posts to the
 * API for everyone to see. Demo: your comments stay on this screen only.
 */
/** compose: false on your own call, where you post Updates instead; others' comments still show. */
export function Comments({ take, compose = true }: { take: Take; compose?: boolean }) {
  const { user } = useStore();
  const [list, setList] = useState<CallComment[]>([]);
  const [draft, setDraft] = useState('');
  const [inputH, setInputH] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let live = true;
    fetchComments(take.id).then((c) => live && setList(c));
    return () => {
      live = false;
    };
  }, [take.id]);

  const post = async () => {
    const text = draft.trim();
    if (!text || !user || busy) return;
    track('comment_posted');
    setError(null);
    if (isSignedInSync()) {
      setBusy(true);
      const r = await postComment(take.id, text, user.handle);
      setBusy(false);
      if (r.error || !r.comment) return setError(r.error ?? 'Couldn’t post that.');
      setList((l) => [r.comment!, ...l]);
    } else {
      setList((l) => [{ id: `local-${Date.now()}`, at: new Date().toISOString(), handle: user.handle, text }, ...l]);
    }
    setDraft('');
    setInputH(20);
  };

  const shown = showAll ? list : list.slice(0, 5);
  const canPost = !!draft.trim() && !busy;
  if (!compose && list.length === 0) return null;

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section} accessibilityRole="header">
        Comments{list.length ? <Text style={s.count}> {list.length}</Text> : null}
      </Text>

      {!compose ? null : user ? (
        <View style={s.composer}>
          <Avatar name={user.handle} size={28} />
          <TextInput
            value={draft}
            onChangeText={(v) => setDraft(v.slice(0, MAX))}
            placeholder="Add a comment"
            placeholderTextColor={colors.muted}
            multiline
            numberOfLines={1}
            onContentSizeChange={(e) => draft && setInputH(Math.min(120, Math.max(20, Math.ceil(e.nativeEvent.contentSize.height))))}
            // Empty: one line. Some mobile browsers report a tall size for an empty box.
            style={[s.input, { height: draft ? inputH : 20 }]}
            accessibilityLabel="Comment on this call"
            maxLength={MAX}
          />
          <Pressable onPress={post} disabled={!canPost} hitSlop={8} accessibilityRole="button" accessibilityLabel="Post comment" accessibilityState={{ disabled: !canPost }} style={({ pressed }) => [s.post, !canPost && s.postOff, pressed && { transform: [{ scale: 0.96 }] }]}>
            <Text style={[s.postText, !canPost && { color: colors.faint }]}>{busy ? '…' : 'Post'}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => router.push('/join')} accessibilityRole="link" style={({ pressed }) => [s.composer, pressed && { opacity: 0.7 }]}>
          <Text style={[type.small, { flex: 1, paddingVertical: 6 }]}>Sign in to comment</Text>
        </Pressable>
      )}
      {error ? <Text style={[type.small, { color: colors.loss }]} accessibilityLiveRegion="polite">{error}</Text> : null}

      {shown.length > 0 && (
        <View style={s.list}>
          {shown.map((c, i) => (
            <View key={c.id} style={[s.item, i > 0 && s.line]}>
              <Pressable onPress={() => router.push(`/maker/${c.handle}`)} hitSlop={6} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Avatar name={c.handle} size={28} />
              </Pressable>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Pressable onPress={() => router.push(`/maker/${c.handle}`)} accessibilityRole="link" accessibilityLabel={`@${c.handle}'s profile`} style={{ flexShrink: 1 }}>
                    <Text style={[s.meta, s.who, oneLine]} numberOfLines={1}>@{c.handle}{c.handle === take.authorHandle ? ' · maker' : ''}</Text>
                  </Pressable>
                  <Text style={[s.meta, { flexShrink: 0 }]}> · {ago(c.at)}</Text>
                </View>
                <Text style={s.text}>{c.text}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
      {list.length > 5 && !showAll && (
        <Pressable onPress={() => setShowAll(true)} accessibilityRole="button" hitSlop={8}>
          <Text style={[type.small, { color: colors.accent, fontFamily: fonts.bodySemi }]}>Show all {list.length}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  count: { fontFamily: fonts.body, color: colors.muted },
  composer: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 24, paddingLeft: 10, paddingRight: 6, paddingVertical: 6 },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink, padding: 0, outlineStyle: 'none', resize: 'none' } as object,
  post: { height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  postOff: { backgroundColor: 'transparent' },
  postText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.white },
  list: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  item: { flexDirection: 'row', gap: space.md, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  who: { fontFamily: fonts.bodySemi, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});
