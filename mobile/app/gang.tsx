/**
 * แก้แก๊ง หรือตั้งแก๊งใหม่ (ไม่มี id): ชื่อแก๊ง เพิ่ม/เอาคนออก ลบแก๊ง บิลเก่าไม่เปลี่ยน
 */
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '../src/alert';
import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { useStore } from '../src/store';
import { Avatar, Button, Field, T } from '../src/components/ui';
import { INPUT_FONT } from '../src/fonts';
import { C, R } from '../src/theme';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export default function GangEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const store = useStore();
  const existing = id ? (store.gangs ?? []).find((g) => g.id === id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [members, setMembers] = useState<string[]>(existing?.members ?? []);
  const [adding, setAdding] = useState('');

  const add = () => {
    const n = clean(adding);
    if (!n) return;
    if (!members.some((m) => m.toLowerCase() === n.toLowerCase())) setMembers([...members, n]);
    setAdding('');
  };
  const canSave = clean(name).length > 0 && members.length >= 2;
  const save = () => {
    if (!canSave) return;
    store.saveGang({ id: existing?.id ?? `g_${Date.now().toString(36)}`, name: clean(name), members });
    router.back();
  };
  const remove = () =>
    Alert.alert(`ลบแก๊ง ${existing?.name}?`, 'แค่ลบชื่อแก๊ง บิลเก่าไม่เปลี่ยน', [
      { text: 'ยกเลิก', style: 'cancel' },
      {
        text: 'ลบแก๊ง',
        style: 'destructive',
        onPress: () => {
          if (existing) store.removeGang(existing.id);
          router.back();
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 28, gap: 14 }} keyboardShouldPersistTaps="handled" style={{ backgroundColor: C.bg }}>
      <T style={{ fontSize: 22, fontWeight: '500' }}>{existing ? 'แก้แก๊ง' : 'ตั้งแก๊งใหม่'}</T>
      <Field label="ชื่อแก๊ง" value={name} onChangeText={setName} placeholder="เช่น แก๊งออฟฟิศ" maxLength={40} />

      <View style={{ gap: 8 }}>
        <T style={{ color: C.muted, fontSize: 13 }}>{`ในแก๊ง ${members.length} คน`}</T>
        {members.map((m) => (
          <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: R.sm, paddingLeft: 10, minHeight: 48 }}>
            <Avatar name={m} size={30} />
            <T style={{ flex: 1 }}>{m}</T>
            <Pressable accessibilityRole="button" accessibilityLabel={`เอา ${m} ออกจากแก๊ง`} onPress={() => setMembers(members.filter((x) => x !== m))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <X size={18} color={C.muted} />
            </Pressable>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={adding}
            onChangeText={setAdding}
            onSubmitEditing={add}
            blurOnSubmit={false}
            returnKeyType="done"
            placeholder="ชื่อเพื่อนที่จะเพิ่ม"
            placeholderTextColor={C.muted}
            accessibilityLabel="ชื่อเพื่อนที่จะเพิ่ม"
            maxLength={40}
            style={{ ...INPUT_FONT, flex: 1, backgroundColor: C.surface, borderRadius: R.sm, paddingHorizontal: 12, minHeight: 48, fontSize: 16, color: C.ink }}
          />
          <Pressable accessibilityRole="button" onPress={add} disabled={!clean(adding)} style={{ minHeight: 48, paddingHorizontal: 16, borderRadius: R.sm, backgroundColor: clean(adding) ? C.accentSoft : C.soft, justifyContent: 'center' }}>
            <T style={{ color: clean(adding) ? C.accentInk : C.muted, fontWeight: '500' }}>เพิ่ม</T>
          </Pressable>
        </View>
        {members.length < 2 ? <T style={{ color: C.muted, fontSize: 12 }}>แก๊งต้องมีอย่างน้อย 2 คน</T> : null}
      </View>

      <Button label={existing ? 'บันทึก' : 'ตั้งแก๊ง'} onPress={save} disabled={!canSave} />
      {existing ? (
        <Pressable accessibilityRole="button" onPress={remove} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ color: C.accentInk }}>ลบแก๊งนี้</T>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
