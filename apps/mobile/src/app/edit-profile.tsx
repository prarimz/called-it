import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Avatar, Button, goBack, Group, PHOTO_TONES, Screen, TopBar } from '@/components/ui';
import { Sheet } from '@/components/Sheet';
import { auraIndex } from '@/lib/aura';
import { myTopics, TOPICS } from '@/lib/topics';
import { SAMPLE_PEOPLE } from '@/lib/rewards';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { useStore } from '@/state/store';
import { colors, fonts, space, type } from '@/lib/theme';

const BIO_MAX = 120;
const TOPICS_MAX = 4;

/** Name, handle and a line about you: what others see on your profile. */
function EditProfile() {
  const { user, updateProfile, takes } = useStore();
  const [name, setName] = useState(user?.name ?? '');
  const [handle, setHandle] = useState(user?.handle ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  // The aura showing now: the one you picked, else the one your handle gets.
  const [tone, setTone] = useState<number | undefined>(user?.tone ?? (user ? auraIndex(user.handle) : undefined));
  const [picking, setPicking] = useState(false);
  // Starts from what your profile shows now: your picks, or the topics your calls are on.
  const [topics, setTopics] = useState<string[]>(() => (user ? myTopics(user, takes).map((t) => t.key) : []));
  if (!user) return null;
  const toggleTopic = (key: string) => setTopics((ts) => (ts.includes(key) ? ts.filter((k) => k !== key) : ts.length < TOPICS_MAX ? [...ts, key] : ts));

  const clean = handle.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 20);
  const taken = clean !== user.handle && SAMPLE_PEOPLE.includes(clean);
  const handleNote = clean.length < 3 ? 'At least 3 letters or numbers' : taken ? `@${clean} is taken` : `@${clean} is yours`;
  const ok = name.trim().length > 0 && clean.length >= 3 && !taken;
  const save = () => {
    if (!ok) return;
    updateProfile({ name: name.trim(), handle: clean, bio: bio.trim() || undefined, tone, topics });
    goBack();
  };

  return (
    <Screen>
      <TopBar
        title="Edit profile"
        right={
          <Pressable onPress={save} disabled={!ok} accessibilityRole="button" accessibilityState={{ disabled: !ok }} hitSlop={10} style={({ pressed }) => [s.save, pressed && { opacity: 0.6 }]}>
            <Text style={[s.saveText, !ok && { color: colors.faint }]}>Save</Text>
          </Pressable>
        }
      />
      <View style={{ alignItems: 'center', gap: space.sm }}>
        <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel="Change photo" style={({ pressed }) => pressed && { opacity: 0.7 }}>
          <Avatar name={clean || user.handle} size={72} tone={tone} />
        </Pressable>
        <Pressable onPress={() => setPicking(true)} hitSlop={10} accessibilityRole="button">
          <Text style={s.link}>Change photo</Text>
        </Pressable>
      </View>
      <Sheet visible={picking} onClose={() => setPicking(false)} title="Choose a photo">
        <View style={{ alignItems: 'center', paddingVertical: space.sm }}><Avatar name={user.handle} size={72} tone={tone} /></View>
        <View style={s.tones}>
          {PHOTO_TONES.map((i) => (
            <Pressable key={i} onPress={() => setTone(i)} accessibilityRole="radio" accessibilityState={{ checked: tone === i }} accessibilityLabel={`Aura ${i + 1}`} style={({ pressed }) => [s.tone, tone === i && s.toneOn, pressed && { transform: [{ scale: 0.94 }] }]}>
              <Avatar name={user.handle} size={36} tone={i} />
            </Pressable>
          ))}
        </View>
        <Button label="Done" onPress={() => setPicking(false)} />
      </Sheet>
      <Group style={{ paddingHorizontal: space.lg }}>
        <Field label="Name" value={name} onChange={setName} max={40} />
        <View style={s.divider}>
          <Field label="Handle" value={handle} onChange={setHandle} max={20} prefix="@" lower />
          <Text style={[type.meta, { marginTop: -6, paddingBottom: space.md, color: taken || clean.length < 3 ? colors.loss : colors.muted }]} accessibilityLiveRegion="polite">{handleNote}</Text>
        </View>
        <View style={s.divider}>
          <Field label="Bio" value={bio} onChange={(v) => setBio(v.slice(0, BIO_MAX))} max={BIO_MAX} multiline placeholder="What you make calls about" />
          <Text style={[type.meta, { marginTop: -6, paddingBottom: space.md, textAlign: 'right' }]}>{bio.length}/{BIO_MAX}</Text>
        </View>
        <View style={[s.divider, s.field, { paddingBottom: space.lg }]}>
          <Text style={s.label}>Topics · pick up to {TOPICS_MAX}</Text>
          <View style={s.chips}>
            {TOPICS.map((t) => {
              const on = topics.includes(t.key);
              const full = !on && topics.length >= TOPICS_MAX;
              return (
                <Pressable key={t.key} onPress={() => toggleTopic(t.key)} disabled={full} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: full }} style={({ pressed }) => [s.chip, on && s.chipOn, full && { opacity: 0.4 }, pressed && { opacity: 0.7 }]}>
                  <Text style={[s.chipText, on && { color: colors.accent }]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Group>
      <Text style={type.meta}>Your photo, name, handle, bio and topics show on your profile and next to your calls.</Text>
    </Screen>
  );
}

function Field({ label, value, onChange, max, prefix, lower, multiline, placeholder }: { label: string; value: string; onChange: (v: string) => void; max: number; prefix?: string; lower?: boolean; multiline?: boolean; placeholder?: string }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center' }}>
        {prefix ? <Text style={[s.input, { color: colors.muted, flex: 0 }]}>{prefix}</Text> : null}
        <TextInput
          value={value}
          onChangeText={onChange}
          maxLength={max}
          autoCapitalize={lower ? 'none' : 'words'}
          autoCorrect={!lower}
          multiline={multiline}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          accessibilityLabel={label}
          style={[s.input, multiline && { minHeight: 44 }]}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  save: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  saveText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accent },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  link: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accent },
  // One row of eight at 390: 36 px orbs, 6 px apart. The chosen one wears a ring with a gap.
  tones: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: space.md },
  tone: { borderRadius: 18 },
  toneOn: { boxShadow: `0 0 0 2px ${colors.sheet}, 0 0 0 4px ${colors.accent}` } as object,
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: colors.fill },
  chipOn: { backgroundColor: colors.accentSoft },
  chipText: { fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink },
  field: { paddingVertical: space.md, gap: 2 },
  label: { ...type.meta },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
});

export default function EditProfileScreen() {
  const gate = useRequireSignIn();
  if (gate) return gate;
  return <EditProfile />;
}
