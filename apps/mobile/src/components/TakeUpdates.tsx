import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { TAKE_UPDATE_MAX, type Take } from '@called-it/shared';
import { Avatar } from './ui';
import { ago } from './Markets';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';

const SLOP = { top: 12, bottom: 12, left: 6, right: 6 };

/**
 * The maker's own notes as the call plays out, newest first. On your own live call
 * you can post one; backers see it here and as a teaser on the call's feed card.
 */
export function TakeUpdates({ take, canPost, onPost }: { take: Take; canPost: boolean; onPost: (text: string) => void }) {
  const [draft, setDraft] = useState('');
  // One line to start; grows with the text (web textareas otherwise open two rows tall).
  const [inputH, setInputH] = useState(20);
  const updates = [...(take.updates ?? [])].reverse();
  const openMaker = () => router.push(`/maker/${take.authorHandle}`);
  if (!canPost && updates.length === 0) return null;

  const post = () => {
    const text = draft.trim();
    if (!text) return;
    onPost(text);
    setDraft('');
    setInputH(20);
  };

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section}>Updates</Text>

      {canPost && (
        // Compact, like a reply box: your avatar, one line that grows as you type, and a small Post.
        <View style={s.composer}>
          <Avatar name={take.authorHandle} size={28} />
          <TextInput
            value={draft}
            onChangeText={(v) => setDraft(v.slice(0, TAKE_UPDATE_MAX))}
            placeholder={updates.length ? 'Post an update for your backers' : 'How’s it going?'}
            placeholderTextColor={colors.muted}
            multiline
            numberOfLines={1}
            onContentSizeChange={(e) => draft && setInputH(Math.min(120, Math.max(20, Math.ceil(e.nativeEvent.contentSize.height))))}
            // Empty: one line. Some mobile browsers report a tall size for an empty box.
            style={[s.input, { height: draft ? inputH : 20 }]}
            accessibilityLabel="Update for your backers"
            maxLength={TAKE_UPDATE_MAX}
          />
          {draft.length > TAKE_UPDATE_MAX - 40 && (
            <Text style={[s.count, draft.length >= TAKE_UPDATE_MAX && { color: colors.warn }]} accessibilityLiveRegion="polite">{TAKE_UPDATE_MAX - draft.length}</Text>
          )}
          <Pressable
            onPress={post}
            disabled={!draft.trim()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Post update"
            accessibilityState={{ disabled: !draft.trim() }}
            style={({ pressed }) => [s.post, !draft.trim() && s.postOff, pressed && { transform: [{ scale: 0.96 }] }]}
          >
            <Text style={[s.postText, !draft.trim() && { color: colors.faint }]}>Post</Text>
          </Pressable>
        </View>
      )}

      {updates.length > 0 && (
        <View style={s.list}>
          {updates.map((u, i) => (
            <View key={u.at + i} style={[s.item, i > 0 && s.line]}>
              {/* Same target as the handle beside it, so hidden from screen readers to avoid a duplicate stop. */}
              <Pressable onPress={openMaker} hitSlop={6} focusable={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={({ pressed }) => pressed && { opacity: 0.6 }}>
                <Avatar name={take.authorHandle} size={28} />
              </Pressable>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Pressable onPress={openMaker} accessibilityRole="link" accessibilityLabel={`@${take.authorHandle}'s profile`} hitSlop={SLOP} style={{ flexShrink: 1 }}>
                    {({ pressed }) => <Text style={[s.meta, s.who, oneLine, pressed && { opacity: 0.6 }]} numberOfLines={1}>@{take.authorHandle}</Text>}
                  </Pressable>
                  <Text style={[s.meta, oneLine, { flexShrink: 0 }]} numberOfLines={1}> · {ago(u.at)}</Text>
                </View>
                <Text style={s.text}>{u.text}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  composer: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 24, paddingLeft: 10, paddingRight: 6, paddingVertical: 6 },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: colors.ink, padding: 0, outlineStyle: 'none', resize: 'none' } as object,
  post: { height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  postOff: { backgroundColor: 'transparent' },
  postText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.white },
  list: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  item: { flexDirection: 'row', gap: space.md, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  count: { fontFamily: fonts.body, fontSize: 12, lineHeight: 36, color: colors.muted, fontVariant: ['tabular-nums'] },
  who: { fontFamily: fonts.bodySemi, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});
