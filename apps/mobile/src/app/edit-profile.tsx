import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Avatar, goBack, Group, Screen, TopBar } from '@/components/ui';
import { SAMPLE_PEOPLE } from '@/lib/rewards';
import { useRequireSignIn } from '@/lib/requireSignIn';
import { useStore } from '@/state/store';
import { colors, fonts, space, type } from '@/lib/theme';

const BIO_MAX = 120;

/** Name, handle and a line about you: what others see on your profile. */
function EditProfile() {
  const { user, updateProfile } = useStore();
  const [name, setName] = useState(user?.name ?? '');
  const [handle, setHandle] = useState(user?.handle ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  if (!user) return null;

  const clean = handle.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 20);
  const taken = clean !== user.handle && SAMPLE_PEOPLE.includes(clean);
  const handleNote = clean.length < 3 ? 'At least 3 letters or numbers' : taken ? `@${clean} is taken` : `@${clean} is yours`;
  const ok = name.trim().length > 0 && clean.length >= 3 && !taken;
  const save = () => {
    if (!ok) return;
    updateProfile({ name: name.trim(), handle: clean, bio: bio.trim() || undefined });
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
      <View style={{ alignItems: 'center' }}>
        <Avatar name={clean || user.handle} size={72} />
      </View>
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
      </Group>
      <Text style={type.meta}>Your name, handle and bio show on your profile and next to your calls.</Text>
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
  field: { paddingVertical: space.md, gap: 2 },
  label: { ...type.meta },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink, padding: 0, outlineStyle: 'none' } as object,
});

export default function EditProfileScreen() {
  const gate = useRequireSignIn();
  if (gate) return gate;
  return <EditProfile />;
}
