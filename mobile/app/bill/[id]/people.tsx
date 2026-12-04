import { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { newPerson, type Bill } from '@bill/shared';
import { notAllowed, sortedBills, useBill, useStore } from '../../../src/store';
import { Avatar, Button, T } from '../../../src/components/ui';
import { CompanionBody } from '../../../src/components/Companion';
import { C, R, shadow } from '../../../src/theme';

/** แก๊งเดิม: ชุดรายชื่อจากบิลก่อน ๆ (ไม่ซ้ำกัน) */
function pastGangs(bills: Bill[], currentId: string) {
  const seen = new Set<string>();
  const gangs: { label: string; names: string[] }[] = [];
  for (const b of bills) {
    if (b.id === currentId || b.people.length < 2) continue;
    const names = b.people.map((p) => p.name);
    const key = [...names].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    gangs.push({ label: `${b.title || 'บิลเก่า'} (${names.length})`, names });
    if (gangs.length >= 3) break;
  }
  return gangs;
}

export default function PeopleSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const store = useStore();
  const [draft, setDraft] = useState('');
  if (!bill) return null;

  const addNames = (names: string[]) => {
    if (!perms?.create.person) return notAllowed(perms, 'เพิ่มคนในบิลนี้');
    const clean = names.map((n) => n.trim()).filter(Boolean);
    update((b) => {
      const have = new Set(b.people.map((p) => p.name));
      const fresh = clean.filter((n) => !have.has(n) && (have.add(n), true));
      return { ...b, people: [...b.people, ...fresh.map(newPerson)] };
    });
    setDraft('');
  };

  const remove = (pid: string, name: string) => {
    const used = bill.items.some((i) => (i.shares[pid] ?? 0) > 0);
    const doRemove = () =>
      update((b) => ({
        ...b,
        people: b.people.filter((p) => p.id !== pid),
        items: b.items.map((i) => {
          const { [pid]: _gone, ...rest } = i.shares;
          return { ...i, shares: rest };
        }),
        tipBy: Object.fromEntries(Object.entries(b.tipBy ?? {}).filter(([k]) => k !== pid)),
      }));
    if (!used) return doRemove();
    Alert.alert(`เอา ${name} ออก?`, 'รายการที่เขากินจะถูกหารใหม่ให้คนที่เหลือ', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'เอาออก', style: 'destructive', onPress: doRemove },
    ]);
  };

  const n = bill.people.length;
  const say = n === 0 ? 'ยังไม่มีใครเลย กินคนเดียวเหรอ~' : n === 1 ? 'คนเดียวก็ไม่ต้องหารนะ 555' : n >= 6 ? `${n} คน! ปาร์ตี้ใหญ่เลย` : `${n} คนแล้ว ใครอีกน้า?`;
  const gangs = pastGangs(sortedBills(store.bills), bill.id);

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 18, gap: 14 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T style={{ fontSize: 22, fontWeight: '600' }}>ใครมาบ้าง</T>
        <T style={{ color: C.muted }}>{n} คน</T>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => addNames(draft.split(','))}
          placeholder="พิมพ์ชื่อ (หลายชื่อคั่นด้วย , )"
          placeholderTextColor={C.muted}
          accessibilityLabel="ชื่อคนหาร"
          returnKeyType="done"
          autoFocus
          style={[{ flex: 1, backgroundColor: C.surface, borderRadius: 16, paddingHorizontal: 14, minHeight: 48, color: C.ink, fontSize: 16 }, shadow]}
        />
        <Button kind="ink" label="เพิ่ม" style={{ minHeight: 48 }} onPress={() => addNames(draft.split(','))} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {bill.people.map((p) => (
          <View key={p.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface, borderRadius: R.pill, padding: 4 }, shadow]}>
            <Avatar name={p.name} size={30} />
            <T>{p.name}</T>
            {perms?.people[p.id]?.delete && <Pressable accessibilityRole="button" accessibilityLabel={`เอา ${p.name} ออก`} onPress={() => remove(p.id, p.name)} hitSlop={8} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
              <X size={16} color={C.muted} />
            </Pressable>}
          </View>
        ))}
      </View>
      {gangs.length > 0 && (
        <View style={{ gap: 6 }}>
          <T style={{ color: C.muted, fontSize: 12 }}>แก๊งเดิม — แตะเพื่อใส่ทั้งแก๊ง</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {gangs.map((g) => (
              <Pressable key={g.label} accessibilityRole="button" onPress={() => addNames(g.names)} style={{ backgroundColor: C.line, borderRadius: R.pill, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' }}>
                <T style={{ fontSize: 14 }}>{g.label}</T>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accentSoft, borderRadius: R.md, padding: 10 }}>
        <CompanionBody mood={n >= 6 ? 'cheer' : 'idle'} size={44} />
        <T style={{ flex: 1, fontSize: 13 }}>{say}</T>
      </View>
      <Button label="เรียบร้อย" onPress={() => router.back()} />
    </ScrollView>
  );
}
