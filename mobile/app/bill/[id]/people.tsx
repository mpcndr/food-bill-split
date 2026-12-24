/**
 * ใครมาบ้าง: จำเพื่อนให้
 * - เพื่อนที่เคยหารด้วย: ทุกชื่อจากบิลเก่าและแก๊ง เรียงจากคนที่หารด้วยบ่อยสุด แตะทีละคน
 * - แก๊ง: กลุ่มที่ตั้งชื่อเก็บไว้ แตะทีเดียวได้ทั้งแก๊ง (คนที่มีอยู่แล้วไม่ซ้ำ) กดค้างเพื่อลบแก๊ง
 * - ใส่แก๊งแล้วเพิ่มคนนอกแก๊ง (เช่น แก๊ง a b c แล้ววันนี้ d มาด้วย) นังหนูถามว่าจะเพิ่ม d เข้าแก๊งไหม
 * - บิลที่ยังไม่ตรงกับแก๊งไหน เก็บคนกลุ่มนี้เป็นแก๊งใหม่ได้
 */
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Plus, Users, X } from 'lucide-react-native';
import { newId, newPerson, type Bill } from '@bill/shared';
import { notAllowed, sortedBills, useBill, useStore, type Gang } from '../../../src/store';
import { Avatar, Button, T } from '../../../src/components/ui';
import { CompanionNote } from '../../../src/components/Companion';
import { C, R, shadow } from '../../../src/theme';
import { FONT, INPUT_FONT } from '../../../src/fonts';

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** everybody we have split with, most often first */
function knownFriends(bills: Bill[], gangs: Gang[]): string[] {
  const count = new Map<string, number>();
  for (const b of bills) for (const p of b.people) count.set(norm(p.name), (count.get(norm(p.name)) ?? 0) + 1);
  for (const g of gangs) for (const m of g.members) if (!count.has(norm(m))) count.set(norm(m), 0);
  return [...count.entries()].filter(([n]) => n).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th')).map(([n]) => n);
}

/** groups from earlier bills that are not saved as a gang yet */
function pastGroups(bills: Bill[], currentId: string, gangs: Gang[]) {
  const seen = new Set(gangs.map((g) => [...g.members].map(norm).sort().join('|')));
  const out: { label: string; names: string[] }[] = [];
  for (const b of bills) {
    if (b.id === currentId || b.people.length < 2) continue;
    const names = b.people.map((p) => norm(p.name));
    const key = [...names].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ label: `${b.title || 'บิลเก่า'} (${names.length})`, names });
    if (out.length >= 3) break;
  }
  return out;
}

/** บิลที่กด "เลือกเอง" แล้ว ไม่ถามเรื่องแก๊งอีก (จนกว่าจะเปิดแอปใหม่) */
const pickedByHand = new Set<string>();

/** คนกลุ่มที่น่าจะมาอีก: คนในบิลล่าสุด (ถ้าตรงกับแก๊งที่ตั้งไว้ ใช้แก๊งนั้น) ไม่มีบิลเก่าก็แก๊งแรก */
function likelyGroup(bills: Bill[], currentId: string, gangs: Gang[]): { names: string[]; gang?: Gang } | null {
  const last = bills.find((b) => b.id !== currentId && b.people.length >= 2);
  if (last) {
    const names = [...new Set(last.people.map((p) => norm(p.name)).filter(Boolean))];
    const key = [...names].sort().join('|');
    const gang = gangs.find((g) => [...g.members].map(norm).sort().join('|') === key);
    if (names.length >= 2) return { names, gang };
  }
  const gang = gangs.find((g) => g.members.length >= 2);
  return gang ? { names: gang.members, gang } : null;
}

export default function PeopleSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const store = useStore();
  const [draft, setDraft] = useState('');
  /** the gang put in during this visit, to offer adding newcomers to it */
  const [usedGang, setUsedGang] = useState<string | null>(null);
  const [gangName, setGangName] = useState('');
  const [byHand, setByHand] = useState(() => pickedByHand.has(id));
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
    Alert.alert(`เอา ${name} ออก?`, 'รายการที่เขากินจะถูกหารใหม่ให้คนที่เหลือ', [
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
  const gang = usedGang ? gangs.find((g) => g.id === usedGang) : undefined;
  const newcomers = gang ? names.filter((n) => !gang.members.map(norm).includes(n)) : [];
  const matchesGang = gangs.some((g) => g.members.length === names.length && g.members.every((m) => here.has(norm(m))));
  const me = norm(store.myName);
  const friends = knownFriends(bills, gangs).filter((n) => !here.has(n) && n !== me);
  const groups = pastGroups(bills, bill.id, gangs);
  const canAdd = !!perms?.create.person;
  /** nobody but me yet */
  const alone = names.every((x) => x === me);
  const same = canAdd && !byHand && alone ? likelyGroup(bills, bill.id, gangs) : null;

  const n = bill.people.length;
  const say =
    newcomers.length && gang
      ? `วันนี้ ${newcomers.join(', ')} มาด้วย ให้หนูจำเข้าแก๊ง${gang.name}เลยไหม~`
      : n === 0
        ? 'ยังไม่มีใครเลย กินคนเดียวเหรอ~'
        : n === 1
          ? 'ใครมาด้วยอีกน้า ใส่ชื่อเพื่อนได้เลย~'
          : n >= 6
            ? `${n} คน! ปาร์ตี้ใหญ่เลย`
            : `${n} คนแล้ว ใครอีกน้า?`;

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
      {same ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.md, padding: 14, gap: 10 }, shadow]}>
          <View>
            <T style={{ fontSize: 16, fontWeight: '500' }}>แก๊งเดิมไหม?</T>
            <T style={{ color: C.muted, fontSize: 13 }}>{`${same.gang ? `${same.gang.name}: ` : ''}${same.names.join(', ')}`}</T>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              kind="secondary"
              label="เลือกเอง"
              style={{ minHeight: 48 }}
              onPress={() => {
                pickedByHand.add(bill.id);
                setByHand(true);
              }}
            />
            <Button label={`ใส่ครบ ${new Set([...names, ...same.names.map(norm)]).size} คน`} style={{ flex: 1, minHeight: 48 }} onPress={() => (same.gang ? applyGang(same.gang) : addNames(same.names))} />
          </View>
        </View>
      ) : null}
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
            <T>{p.name}</T>
            {perms?.people[p.id]?.delete && (
              <Pressable accessibilityRole="button" accessibilityLabel={`เอา ${p.name} ออก`} onPress={() => remove(p.id, p.name)} hitSlop={8} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
                <X size={16} color={C.muted} />
              </Pressable>
            )}
          </View>
        ))}
      </View>

      {newcomers.length > 0 && gang ? (
        <View style={{ backgroundColor: C.accentSoft, borderRadius: R.md, padding: 12, gap: 8 }}>
          <T style={{ color: C.accentInk }}>เพิ่ม {newcomers.join(', ')} เข้าแก๊ง{gang.name}ไหม</T>
          <Button
            kind="secondary"
            style={{ minHeight: 40, backgroundColor: C.surface }}
            label="เพิ่มเข้าแก๊ง"
            onPress={() => {
              store.saveGang({ ...gang, members: [...gang.members, ...newcomers] });
              setUsedGang(gang.id);
            }}
          />
        </View>
      ) : null}

      {(gangs.length > 0 || groups.length > 0) && (
        <View style={{ gap: 8 }}>
          <T style={{ color: C.muted, fontSize: 12 }}>แก๊ง แตะเพื่อใส่ทั้งแก๊ง (คนที่มีแล้วไม่ซ้ำ)</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {gangs.map((g) => (
              <Chip key={g.id} strong label={`${g.name} ${g.members.length}`} onPress={() => applyGang(g)} onLongPress={() => askRemoveGang(g)} />
            ))}
            {groups.map((g) => (
              <Chip key={g.label} strong label={g.label} onPress={() => addNames(g.names)} />
            ))}
          </View>
        </View>
      )}

      {(me && !here.has(me)) || friends.length > 0 ? (
        <View style={{ gap: 8 }}>
          <T style={{ color: C.muted, fontSize: 12 }}>เพื่อนที่เคยหารด้วย แตะทีละคน</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {me && !here.has(me) ? <Chip label={`${me} (ฉัน)`} onPress={() => addNames([me])} /> : null}
            {friends.slice(0, 16).map((f) => (
              <Chip key={f} label={f} onPress={() => addNames([f])} />
            ))}
          </View>
        </View>
      ) : null}

      {n >= 2 && !matchesGang && !(newcomers.length && gang) ? (
        <View style={[{ backgroundColor: C.surface, borderRadius: R.md, padding: 12, gap: 8 }, shadow]}>
          <T style={{ fontWeight: '600' }}>เก็บ {n} คนนี้เป็นแก๊ง</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={gangName}
              onChangeText={setGangName}
              placeholder="ชื่อแก๊ง เช่น ออฟฟิศ"
              placeholderTextColor={C.muted}
              accessibilityLabel="ชื่อแก๊ง"
              style={{ ...INPUT_FONT, flex: 1, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, color: C.ink, fontSize: 16 }}
            />
            <Button
              kind="ink"
              label="เก็บ"
              style={{ minHeight: 44 }}
              disabled={!norm(gangName)}
              onPress={() => {
                const g = { id: newId('g'), name: norm(gangName), members: names };
                store.saveGang(g);
                setUsedGang(g.id);
                setGangName('');
              }}
            />
          </View>
        </View>
      ) : null}

      <CompanionNote mood={newcomers.length ? 'peek' : n >= 6 ? 'cheer' : 'idle'} say={say} />
      <Button label="เรียบร้อย" onPress={() => router.back()} />
    </ScrollView>
  );
}
