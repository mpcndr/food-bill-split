/**
 * ใครมาบ้าง: จำเพื่อนให้
 * - เราอยู่ในบิลที่เราสร้างเสมอ เอาออกไม่ได้
 * - เพื่อนที่หารด้วยบ่อย: หารด้วยกัน 3 บิลขึ้นไป แตะทีละคน
 * - แก๊ง: กลุ่มที่ตั้งชื่อเก็บไว้ แตะทีเดียวได้ทั้งแก๊ง (คนที่มีอยู่แล้วไม่ซ้ำ) กดค้างเพื่อลบแก๊ง
 * - กด "เรียบร้อย" แล้วค่อยถามเรื่องแก๊ง ครั้งเดียวต่อกลุ่ม (gangAsk.ts)
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '../../../src/alert';
import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Users, X } from 'lucide-react-native';
import { ME_NAME, newPerson, personOf, type Bill } from '@bill/shared';
import { notAllowed, sortedBills, useBill, useStore, type Gang } from '../../../src/store';
import { Avatar, Button, T } from '../../../src/components/ui';
import { GangSheet } from '../../../src/components/GangSheet';
import { gangAsk, type GangAsk } from '../../../src/gangAsk';
import { C, R, shadow } from '../../../src/theme';
import { FONT, INPUT_FONT } from '../../../src/fonts';

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** หารด้วยกันกี่บิลขึ้นไปถึงจะแนะนำชื่อ */
const OFTEN = 3;

/** friends we split with often, most often first (this bill doesn't count) */
function oftenFriends(bills: Bill[], currentId: string): string[] {
  const count = new Map<string, number>();
  for (const b of bills) if (b.id !== currentId) for (const n of new Set(b.people.map((p) => norm(p.name)))) if (n) count.set(n, (count.get(n) ?? 0) + 1);
  return [...count.entries()].filter(([, c]) => c >= OFTEN).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th')).map(([n]) => n);
}

export default function PeopleSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const store = useStore();
  const [draft, setDraft] = useState('');
  /** the gang put in during this visit, to offer adding newcomers to it (gangAsk) */
  const [usedGang, setUsedGang] = useState<string | null>(null);
  const [ask, setAsk] = useState<GangAsk | null>(null);
  const bills = useMemo(() => sortedBills(store.bills), [store.bills]);
  const gangs = store.gangs ?? [];
  if (!bill) return null;

  const here = new Set(bill.people.map((p) => norm(p.name)));
  const addNames = (names: string[]) => {
    if (!perms?.create.person) return notAllowed(perms, 'addPerson');
    const clean = names.map(norm).filter(Boolean);
    update((b) => {
      const have = new Set(b.people.map((p) => norm(p.name)));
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
        payerId: b.payerId === pid ? null : b.payerId,
        tipBy: Object.fromEntries(Object.entries(b.tipBy ?? {}).filter(([k]) => k !== pid)),
      }));
    if (!used) return doRemove();
    Alert.alert(`เอา ${name} ออก?`, 'รายการที่เขาหารอยู่จะถูกหารใหม่ให้คนที่เหลือ', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'เอาออก', style: 'destructive', onPress: doRemove },
    ]);
  };

  const applyGang = (g: Gang) => {
    addNames(g.members);
    setUsedGang(g.id);
  };
  const askRemoveGang = (g: Gang) =>
    Alert.alert(`ลบแก๊ง ${g.name}?`, 'แค่ลบชื่อแก๊ง บิลเก่าไม่เปลี่ยน', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'ลบแก๊ง', style: 'destructive', onPress: () => store.removeGang(g.id) },
    ]);

  const names = bill.people.map((p) => norm(p.name));
  const me = norm(store.myName) || ME_NAME;
  const myId = personOf(bill, perms?.userId, store.myName);
  const friends = oftenFriends(bills, bill.id).filter((n) => !here.has(n) && n !== me);
  const canAdd = !!perms?.create.person;

  const done = () => {
    const q = gangAsk(names, me, gangs, store.gangAsked, usedGang);
    if (q) setAsk(q);
    else router.back();
  };

  const n = bill.people.length;
  const Chip = ({ label, onPress, onLongPress, strong }: { label: string; onPress: () => void; onLongPress?: () => void; strong?: boolean }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={onLongPress ? 'กดค้างเพื่อลบ' : undefined}
      disabled={!canAdd}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: strong ? C.accentSoft : C.surface, borderRadius: R.pill, paddingLeft: 4, paddingRight: 12, minHeight: 40, opacity: canAdd ? 1 : 0.5, ...shadow }}
    >
      {strong ? (
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Users size={16} color={C.accentInk} />
        </View>
      ) : (
        <Avatar name={label} size={30} />
      )}
      <T style={{ fontSize: 14, color: strong ? C.accentInk : C.ink }}>{label}</T>
      {!strong ? <Plus size={14} color={C.muted} /> : null}
    </Pressable>
  );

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
          style={[{ ...INPUT_FONT, flex: 1, backgroundColor: C.surface, borderRadius: 16, paddingHorizontal: 14, minHeight: 48, color: C.ink, fontSize: 16 }, shadow]}
        />
        <Button kind="ink" label="เพิ่ม" style={{ minHeight: 48 }} onPress={() => addNames(draft.split(','))} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {bill.people.map((p) => (
          <View key={p.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface, borderRadius: R.pill, padding: 4 }, shadow]}>
            <Avatar name={p.name} size={30} />
            <T style={{ paddingRight: p.id === myId ? 8 : 0 }}>{p.id === myId && p.name !== ME_NAME ? `${p.name} (ฉัน)` : p.name}</T>
            {perms?.people[p.id]?.delete && !(p.id === myId && perms.role === 'owner') && (
              <Pressable accessibilityRole="button" accessibilityLabel={`เอา ${p.name} ออก`} onPress={() => remove(p.id, p.name)} hitSlop={8} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                <X size={16} color={C.muted} />
              </Pressable>
            )}
          </View>
        ))}
      </View>

      {!store.myName ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/profile')} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T style={{ fontSize: 13, color: C.accentInk }}>เพื่อนจะเห็นชื่อคุณว่า "ฉัน" แตะเพื่อตั้งชื่อเล่น</T>
        </Pressable>
      ) : null}

      {gangs.length > 0 && (
        <View style={{ gap: 8 }}>
          <T style={{ color: C.muted, fontSize: 12 }}>แก๊ง แตะเพื่อใส่ทั้งแก๊ง (คนที่มีแล้วไม่ซ้ำ)</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {gangs.map((g) => (
              <Chip key={g.id} strong label={`${g.name} ${g.members.length}`} onPress={() => applyGang(g)} onLongPress={() => askRemoveGang(g)} />
            ))}
          </View>
        </View>
      )}

      {!myId || friends.length > 0 ? (
        <View style={{ gap: 8 }}>
          <T style={{ color: C.muted, fontSize: 12 }}>เพื่อนที่หารด้วยบ่อย แตะทีละคน</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {!myId ? <Chip label={`${me} (ฉัน)`} onPress={() => addNames([me])} /> : null}
            {friends.slice(0, 16).map((f) => (
              <Chip key={f} label={f} onPress={() => addNames([f])} />
            ))}
          </View>
        </View>
      ) : null}

      <Button label="เรียบร้อย" onPress={done} />
      <GangSheet
        ask={ask}
        people={names.filter((x) => x !== ME_NAME)}
        onDone={() => {
          setAsk(null);
          // ให้แผ่นถามปิดก่อน แล้วค่อยปิดแผ่นนี้
          setTimeout(() => router.back(), 300);
        }}
      />
    </ScrollView>
  );
}
