import { useMemo } from 'react';
import { Alert, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Archive, Camera, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { computeSplit, currencyInfo, formatDateTime, isForeign, toThb, type SplitMode } from '@bill/shared';
import { useBill, useStore } from '../../../src/store';
import { Avatar, Button, Card, Header, IconButton, Pill, Segmented, T } from '../../../src/components/ui';
import { Companion, type Mood } from '../../../src/components/Companion';
import { DateTimeField } from '../../../src/components/DateTimeField';
import { CurrencyField } from '../../../src/components/CurrencyField';
import { SwipeRow } from '../../../src/components/SwipeRow';
import { levelFor } from '../../../src/companion';
import { C, fmt, R, shadow } from '../../../src/theme';

export default function BillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms, syncError } = useBill(id);
  const store = useStore();
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  if (!bill || !split) return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}><Header title="ไม่พบบิล" /></SafeAreaView>;

  const go = (screen: 'people' | 'item' | 'share' | 'charges' | 'summary' | 'scan' | 'delete', extra: Record<string, string> = {}) =>
    router.push({ pathname: `/bill/[id]/${screen}`, params: { id: bill.id, ...extra } });

  const name = (pid: string) => bill.people.find((p) => p.id === pid)?.name ?? '';
  /** amounts in the receipt's own currency */
  const money = (n: number) => (isForeign(bill.currency) ? `${currencyInfo(bill.currency.code).symbol}${fmt(n)}` : `${fmt(n)} ฿`);
  const drafts = Object.values(store.drafts).filter((d) => d.billId === bill.id).sort((a, b) => a.createdAt - b.createdAt);
  const unassigned = bill.items.filter((i) => split.items.find((s) => s.itemId === i.id && !s.ok));
  const ready = bill.people.length > 0 && bill.items.length > 0;
  const matched = split.statedTotal !== null && Math.abs(split.grandTotal - split.statedTotal) < 0.005;

  let mood: Mood = 'idle';
  let say: string;
  if (!bill.people.length) say = 'เริ่มจากใส่ชื่อเพื่อนก่อนน้า แล้วค่อยเอาใบเสร็จมาให้หนูดู~';
  else if (!bill.items.length) say = 'สแกนใบเสร็จหรือกรอกรายการได้เลย หนูรออยู่~';
  else if (unassigned.length && bill.splitMode === 'by-item') {
    mood = 'worry';
    say = `${unassigned[0].name || 'รายการหนึ่ง'} ยังไม่มีใครกินนะ แตะเพื่อเลือกได้เลย`;
  } else if (matched) {
    mood = 'cheer';
    say = 'ตรงเป๊ะ! พร้อมดูยอดแล้ว';
  } else say = bill.splitMode === 'equal' ? 'หารเท่ากันง่ายสุด! แต่คนกินน้อยอาจไม่แฮปปี้นะ~' : 'หารครบแล้ว ดูยอดได้เลย~';

  const chargeText = bill.charges.length
    ? bill.charges.map((c) => `${c.kind === 'service' ? 'SC' : c.kind === 'vat' ? 'VAT' : c.label}${c.rate ? ` ${c.rate}%` : ''}`).join(', ')
    : 'ยังไม่มี แตะเพื่อคิด SC / VAT';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header
        title={bill.title || 'บิลใหม่'}
        subtitle={[bill.restaurant, bill.date, bill.people.length ? `${bill.people.length} คน` : ''].filter(Boolean).join(', ')}
        right={
          perms?.bill.delete ? (
            <IconButton label="ลบบิลนี้" onPress={() => go('delete')} bg={C.surface}>
              <Trash2 size={20} color={C.accentInk} />
            </IconButton>
          ) : undefined
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200, gap: 14 }} keyboardShouldPersistTaps="handled">
        {(syncError || perms?.role !== 'owner') && (
          <View style={{ backgroundColor: syncError ? C.accentSoft : C.soft, borderRadius: R.md, padding: 10 }}>
            <T style={{ fontSize: 13, color: syncError ? C.accentInk : C.muted }}>
              {syncError
                ? `ยังซิงก์ไม่ได้: ${syncError} ปุ่มลบจะใช้ได้เมื่อเซิร์ฟเวอร์ยืนยันสิทธิ์`
                : perms
                  ? perms.role === 'editor'
                    ? 'คุณเป็นสมาชิก: เพิ่มรายการได้ แก้/ลบได้เฉพาะที่คุณเพิ่ม'
                    : 'รอเจ้าของบิลอนุมัติก่อนนะ'
                  : 'กำลังเช็กสิทธิ์กับเซิร์ฟเวอร์…'}
            </T>
          </View>
        )}
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pencil size={16} color={C.muted} />
            <TextInput
              value={bill.title}
              onChangeText={(t) => update((b) => ({ ...b, title: t }))}
              placeholder="ชื่อบิล เช่น ชาบูวันศุกร์"
              placeholderTextColor={C.muted}
              accessibilityLabel="ชื่อบิล"
              style={{ flex: 1, fontSize: 20, fontWeight: '600', color: C.ink, paddingVertical: 4 }}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={bill.restaurant} onChangeText={(t) => update((b) => ({ ...b, restaurant: t }))} placeholder="ร้าน" placeholderTextColor={C.muted} accessibilityLabel="ร้าน" style={{ flex: 1, backgroundColor: C.soft, borderRadius: 12, padding: 10, color: C.ink }} />
          </View>
          <DateTimeField value={bill.date} onChange={(v) => update((b) => ({ ...b, date: v }))} />
          <CurrencyField value={bill.currency} onChange={(c) => update((b) => ({ ...b, currency: c }))} />
        </Card>

        {drafts.length > 0 && (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Archive size={16} color={C.muted} />
              <T style={{ color: C.muted, fontSize: 13 }}>ใบเสร็จที่ถ่ายเก็บไว้ {drafts.length} ใบ แตะเพื่อตรวจแล้วเอาเข้าบิล</T>
            </View>
            {drafts.map((d) => (
              <SwipeRow key={d.id} onDelete={() => store.removeDraft(d.id)} label="ลบรูปที่เก็บไว้" radius={R.md}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`ใบเสร็จที่เก็บไว้ ${d.review ? `อ่านแล้ว ${d.review.items.length} รายการ` : 'ยังไม่ได้อ่าน'}`}
                  onPress={() => router.push({ pathname: '/bill/[id]/scan', params: { id: bill.id, draft: d.id } })}
                  style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: R.md, padding: 10 }, shadow]}
                >
                  <Image source={{ uri: d.photo }} style={{ width: 48, height: 64, borderRadius: 8, backgroundColor: C.soft }} />
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600' }}>{d.review ? `อ่านแล้ว ${d.review.items.length} รายการ` : 'ยังไม่ได้อ่าน'}</T>
                    <T style={{ color: C.muted, fontSize: 12 }}>เก็บไว้ {formatDateTime(new Date(d.createdAt))}</T>
                  </View>
                  <ChevronRight size={20} color={C.muted} />
                </Pressable>
              </SwipeRow>
            ))}
          </View>
        )}

        {bill.items.length > 0 && (
          <Card tone="pink" style={{ gap: 4 }}>
            <T style={{ color: C.muted, fontSize: 12 }}>รวมทั้งบิล</T>
            <T style={{ fontSize: 30, fontWeight: '700' }}>
              {money(split.grandTotal)}
            </T>
            {isForeign(bill.currency) ? <T style={{ color: C.muted, fontSize: 13 }}>ประมาณ {fmt(toThb(split.grandTotal, bill.currency))} ฿</T> : null}
            {matched ? <Pill check label="ยอดตรงใบเสร็จ" /> : split.statedTotal !== null ? <Pill tone="white" label={`ใบเสร็จ ${money(split.statedTotal)}`} /> : null}
          </Card>
        )}

        <Segmented<SplitMode>
          label="วิธีหาร"
          value={bill.splitMode}
          onChange={(v) => update((b) => ({ ...b, splitMode: v }))}
          options={[
            { value: 'by-item', label: 'หารตามที่กิน' },
            { value: 'equal', label: 'หารเท่ากัน' },
          ]}
        />

        <View style={{ gap: 8 }}>
          <T style={{ fontWeight: '600' }}>ใครมาบ้าง</T>
          {bill.people.length === 0 ? (
            <Button kind="dashed" label="เพิ่มคนหาร" icon={<Plus size={20} color={C.ink} />} onPress={() => go('people')} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {bill.people.map((p) => (
                <Pressable key={p.id} onPress={() => go('people')} style={{ alignItems: 'center', gap: 4 }} accessibilityRole="button" accessibilityLabel={`แก้ไขคนหาร ${p.name}`}>
                  <Avatar name={p.name} size={44} />
                  <T style={{ fontSize: 12 }}>{p.name}</T>
                </Pressable>
              ))}
              <IconButton label="เพิ่มคน" onPress={() => go('people')} bg={C.line}>
                <Plus size={20} color={C.ink} />
              </IconButton>
            </ScrollView>
          )}
        </View>

        <Pressable accessibilityRole="button" onPress={() => go('charges')} style={[{ backgroundColor: C.surface, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center' }, shadow]}>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '600' }}>ค่าบริการ / ภาษี / ส่วนลด</T>
            <T style={{ color: C.muted, fontSize: 12 }}>{chargeText}</T>
          </View>
          <ChevronRight size={20} color={C.muted} />
        </Pressable>

        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <T style={{ fontWeight: '600' }}>รายการ ({bill.items.length})</T>
            {bill.splitMode === 'by-item' && bill.items.length > 0 && (
              <T style={{ color: unassigned.length ? C.accentInk : C.muted, fontSize: 12 }}>
                หารแล้ว {bill.items.length - unassigned.length} / {bill.items.length}
              </T>
            )}
          </View>
          {bill.items.length === 0 ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => go('scan')} style={{ flex: 1, backgroundColor: C.ink, borderRadius: R.lg, padding: 16, minHeight: 110, justifyContent: 'space-between' }}>
                <Camera size={24} color={C.bg} />
                <View>
                  <T style={{ color: C.bg, fontWeight: '600' }}>สแกนใบเสร็จ</T>
                  <T style={{ color: C.bg, opacity: 0.8, fontSize: 12 }}>เร็วสุด แนะนำ</T>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => go('item')} style={[{ flex: 1, backgroundColor: C.surface, borderRadius: R.lg, padding: 16, minHeight: 110, justifyContent: 'space-between' }, shadow]}>
                <Pencil size={24} color={C.ink} />
                <View>
                  <T style={{ fontWeight: '600' }}>กรอกเอง</T>
                  <T style={{ color: C.muted, fontSize: 12 }}>ทีละรายการ</T>
                </View>
              </Pressable>
            </View>
          ) : (
            bill.items.map((it) => {
              const sp = split.items.find((s) => s.itemId === it.id);
              const bad = !sp?.ok;
              const who = Object.entries(it.shares)
                .filter(([, n]) => n > 0)
                .map(([pid]) => name(pid))
                .filter(Boolean);
              const sub =
                it.lineTotal === null
                  ? 'ยังไม่มีราคา แตะเพื่อใส่'
                  : bill.splitMode === 'equal'
                    ? 'ทุกคนหารเท่ากัน'
                    : who.length
                      ? who.join(', ')
                      : 'ยังไม่มีใครกิน แตะเพื่อเลือก';
              const removeItem = () =>
                Alert.alert('ลบรายการนี้?', it.name || it.nameTh || 'ไม่มีชื่อ', [
                  { text: 'ยกเลิก', style: 'cancel' },
                  { text: 'ลบ', style: 'destructive', onPress: () => update((b) => ({ ...b, items: b.items.filter((x) => x.id !== it.id) })) },
                ]);
              return (
                <SwipeRow key={it.id} enabled={!!perms?.items[it.id]?.delete} onDelete={removeItem} label="ลบรายการ">
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint={perms?.items[it.id]?.delete ? 'ปัดไปทางซ้ายเพื่อลบ' : undefined}
                  onPress={() => (it.lineTotal === null || bill.splitMode === 'equal' ? go('item', { itemId: it.id }) : go('share', { itemId: it.id }))}
                  onLongPress={() => go('item', { itemId: it.id })}
                  style={[{ backgroundColor: bad && bill.splitMode === 'by-item' ? C.accentSoft : C.surface, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow]}
                >
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600' }} numberOfLines={1}>
                      {it.name || it.nameTh || 'ไม่มีชื่อ'}
                    </T>
                    <T style={{ fontSize: 12, color: bad ? C.accentInk : C.muted }} numberOfLines={1}>
                      {sub}
                    </T>
                  </View>
                  <T style={{ fontSize: 17 }}>{it.lineTotal === null ? '?' : fmt(it.lineTotal)}</T>
                </Pressable>
                </SwipeRow>
              );
            })
          )}
          {bill.items.some((it) => perms?.items[it.id]?.delete) && (
            <T style={{ fontSize: 12, color: C.muted, textAlign: 'center' }}>ปัดรายการไปทางซ้ายเพื่อลบ</T>
          )}
          {bill.items.length > 0 && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button kind="dashed" style={{ flex: 1 }} label="เพิ่มรายการ" icon={<Plus size={18} color={C.ink} />} onPress={() => go('item')} />
              <Button kind="dashed" style={{ flex: 1 }} label="สแกนเพิ่ม" icon={<Camera size={18} color={C.ink} />} onPress={() => go('scan')} />
            </View>
          )}
        </View>
      </ScrollView>

      <Companion bottom={96} mood={mood} say={say} level={levelFor(store.wealth).name} />

      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', gap: 10 }}>
        <Button style={{ flex: 1 }} label={ready ? 'ดูว่าใครจ่ายเท่าไหร่' : 'ใส่คนกับรายการก่อน'} disabled={!ready} onPress={() => go('summary')} />
        <IconButton label="สแกนใบเสร็จ" onPress={() => go('scan')} size={56} bg={C.ink}>
          <Camera size={24} color={C.bg} />
        </IconButton>
      </View>
    </SafeAreaView>
  );
}
