import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { TAKE_UPDATE_MAX, type Take } from '@called-it/shared';
import { Avatar, Button } from './ui';
import { ago } from './Markets';
import { colors, fonts, radius, space, type, oneLine } from '@/lib/theme';

const SLOP = { top: 12, bottom: 12, left: 6, right: 6 };

/**
 * The maker's own notes as the call plays out, newest first. On your own live call
 * you can post one; backers see it here and as a teaser on the call's feed card.
 */
export function TakeUpdates({ take, canPost, onPost }: { take: Take; canPost: boolean; onPost: (text: string) => void }) {
  const [draft, setDraft] = useState('');
  const updates = [...(take.updates ?? [])].reverse();
  const openMaker = () => router.push(`/maker/${take.authorHandle}`);
  if (!canPost && updates.length === 0) return null;

  const post = () => {
    const text = draft.trim();
    if (!text) return;
    onPost(text);
    setDraft('');
  };

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.section}>Updates</Text>

      {canPost && (
        <View style={s.composer}>
          <TextInput
            value={draft}
            onChangeText={(v) => setDraft(v.slice(0, TAKE_UPDATE_MAX))}
            placeholder={updates.length ? 'What’s changed?' : 'How’s it going?'}
            placeholderTextColor={colors.muted}
            multiline
            style={s.input}
            accessibilityLabel="Update for your backers"
            maxLength={TAKE_UPDATE_MAX}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
            <Text style={[s.count, draft.length >= TAKE_UPDATE_MAX && { color: colors.warn }]} accessibilityLiveRegion="polite">
              {draft.length ? `${draft.length}/${TAKE_UPDATE_MAX}` : ''}
            </Text>
            <Button label="Post" disabled={!draft.trim()} onPress={post} style={{ height: 40, paddingHorizontal: space.lg }} />
          </View>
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
  composer: { gap: space.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: space.md },
  input: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink, minHeight: 64, textAlignVertical: 'top' },
  list: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  item: { flexDirection: 'row', gap: space.md, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  meta: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  count: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  who: { fontFamily: fonts.bodySemi, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
});
