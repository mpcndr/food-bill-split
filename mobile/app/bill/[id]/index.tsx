import { useCallback, useMemo, useState, Fragment } from 'react';
import { Alert, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Archive, Camera, ChevronRight, Pencil, Percent, Plus, Store, Trash2, UserPlus, Users, UtensilsCrossed } from 'lucide-react-native';
import { computeSplit, currencyInfo, formatDateTime, isForeign, toThb, type SplitMode } from '@bill/shared';
import { useBill, useStore } from '../../../src/store';
import { roomsApi } from '../../../src/api';
import { Avatar, AvatarStack, Button, Card, Header, IconButton, IconTile, Segmented, SectionTitle, T } from '../../../src/components/ui';
import { Companion, type Mood } from '../../../src/components/Companion';
import { DateTimeField } from '../../../src/components/DateTimeField';
import { CurrencyField } from '../../../src/components/CurrencyField';
import { FEATURES } from '../../../src/features';
import { tierFor, useCheeky, useWealth } from '../../../src/companion';
import { progressOf } from '../../../src/collect';
import { BillSteps } from '../../../src/components/BillSteps';
import { C, fmt, ON_DARK, R, shadow, TINTS } from '../../../src/theme';

export default function BillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms, syncError } = useBill(id);
  const store = useStore();
  const wealth = useWealth();
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  // shared bill: take the latest copy each time the screen shows; owner: how many friends are waiting
  const [waiting, setWaiting] = useState(0);
  const shared = !!bill && Object.keys(bill.members ?? {}).length > 0;
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      if (shared) void store.refreshBill(id);
      if (!perms?.bill.manageMembers) return;
      const check = () =>
        roomsApi
          .members(id)
          .then((m) => setWaiting(m.filter((x) => x.role === 'pending').length))
          .catch(() => undefined);
      void check();
      const t = setInterval(check, 10000);
      return () => clearInterval(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, shared, perms?.bill.manageMembers]),
  );
  // cheeky pose: a dish nobody ate yet (once a day)
  const inspect = useCheeky('inspect', !!bill && !!split && bill.splitMode === 'by-item' && split.items.some((s) => !s.ok));
  if (!bill || !split) return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}><Header title="ไม่พบบิล" /></SafeAreaView>;

  const invite = () => (store.myName ? go('invite') : router.push({ pathname: '/profile', params: { then: `/bill/${bill.id}/invite` } }));
  const go = (screen: 'people' | 'item' | 'share' | 'charges' | 'summary' | 'scan' | 'delete' | 'invite', extra: Record<string, string> = {}) =>
    router.push({ pathname: `/bill/[id]/${screen}`, params: { id: bill.id, ...extra } });

  const name = (pid: string) => bill.people.find((p) => p.id === pid)?.name ?? '';
  /** amounts in the receipt's own currency */
  const money = (n: number) => (isForeign(bill.currency) ? `${currencyInfo(bill.currency.code).symbol}${fmt(n)}` : `${fmt(n)} ฿`);
  const drafts = Object.values(store.drafts).filter((d) => d.billId === bill.id).sort((a, b) => a.createdAt - b.createdAt);
  const unassigned = bill.items.filter((i) => split.items.find((s) => s.itemId === i.id && !s.ok));
  const ready = bill.people.length > 0 && bill.items.length > 0;
  const matched = split.statedTotal !== null && Math.abs(split.grandTotal - split.statedTotal) < 0.005;
  const progress = progressOf(bill, perms, store.myName);

  let mood: Mood = 'idle';
  let say: string;
  if (!bill.people.length) say = 'เริ่มจากใส่ชื่อเพื่อนก่อนน้า แล้วค่อยเอาใบเสร็จมาให้หนูดู~';
  else if (!bill.items.length) say = 'สแกนใบเสร็จหรือกรอกรายการได้เลย หนูรออยู่~';
  else if (unassigned.length && bill.splitMode === 'by-item') {
    mood = inspect ? 'inspect' : 'worry';
    say = inspect
      ? `${unassigned[0].name || 'จานนี้'} ใครแอบกินแล้วไม่บอก ฮึ\nแตะเพื่อเลือกคนกินได้เลย`
      : `${unassigned[0].name || 'รายการหนึ่ง'} ยังไม่มีใครกินนะ แตะเพื่อเลือกได้เลย`;
  } else if (progress.stage === 'done') {
    mood = 'cheer';
    say = 'เก็บครบทุกคนแล้ว เย้~ บิลนี้จบสวย';
  } else if (progress.stage === 'collect') {
    mood = 'collect';
    say = progress.owed.length ? `${progress.owed.map((d) => d.name).join(', ')} ยังไม่โอนน้า
ให้หนูไปทวงจากหน้าแรกได้` : 'ส่งยอดแล้ว รอเพื่อนโอนน้า~';
  } else if (matched) {
    mood = 'cheer';
    say = 'ตรงเป๊ะ! เหลือส่งยอดเข้าไลน์อีกขั้นเดียว';
  } else say = bill.splitMode === 'equal' ? 'หารเท่ากันง่ายสุด! แต่คนกินน้อยอาจไม่แฮปปี้นะ~' : 'หารครบแล้ว ดูยอดได้เลย~';

  const chargeText = bill.charges.length
    ? bill.charges.map((c) => `${c.kind === 'service' ? 'SC' : c.kind === 'vat' ? 'VAT' : c.label}${c.rate ? ` ${c.rate}%` : ''}`).join(', ')
    : 'ไม่มี';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header
        title={bill.title || 'บิลใหม่'}
        subtitle={bill.people.length ? `${bill.people.length} คน` : undefined}
        right={
          perms?.bill.delete ? (
            <IconButton label="ลบบิลนี้" onPress={() => go('delete')} bg={C.surface}>
              <Trash2 size={20} color={C.accentInk} />
            </IconButton>
          ) : undefined
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200, gap: 14 }} keyboardShouldPersistTaps="handled">
        <BillSteps progress={progress} />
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
        <View style={{ backgroundColor: C.ink, borderRadius: R.xl, padding: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T style={{ color: ON_DARK.muted, fontSize: 13 }}>รวมทั้งบิล</T>
              {/* the whole bill, even while some dishes have nobody on them yet */}
              <T style={{ color: C.onStrong, fontSize: 30, fontWeight: '700' }}>{money(split.billTotal)}</T>
              {isForeign(bill.currency) ? <T style={{ color: ON_DARK.muted, fontSize: 13 }}>ประมาณ {fmt(toThb(split.billTotal, bill.currency))} ฿</T> : null}
              {Math.abs(split.billTotal - split.grandTotal) >= 0.005 ? <T style={{ color: ON_DARK.muted, fontSize: 13 }}>หารแล้ว {money(split.grandTotal)}</T> : null}
            </View>
            {matched ? (
              <View style={{ backgroundColor: C.ok, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
                <T style={{ color: C.onStrong, fontSize: 12, fontWeight: '700' }}>ตรงกับใบเสร็จ</T>
              </View>
            ) : split.statedTotal !== null ? (
              <View style={{ backgroundColor: ON_DARK.line, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
                <T style={{ color: C.onStrong, fontSize: 12 }}>ใบเสร็จ {money(split.statedTotal)}</T>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {/* who is in this bill: faces, +n past five, tap to see or change */}
            <Pressable accessibilityRole="button" accessibilityLabel={`คนในบิล ${bill.people.map((p) => p.name).join(', ')} แตะเพื่อแก้`} onPress={() => go('people')} hitSlop={8}>
              {bill.people.length ? (
                <AvatarStack names={bill.people.map((p) => p.name)} size={26} max={5} ring={C.ink} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Users size={14} color={ON_DARK.muted} />
                  <T style={{ color: ON_DARK.muted, fontSize: 13 }}>ยังไม่มีคน</T>
                </View>
              )}
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <UtensilsCrossed size={14} color={ON_DARK.muted} />
              <T style={{ color: ON_DARK.muted, fontSize: 13 }}>{bill.items.length} รายการ</T>
            </View>
          </View>
        </View>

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
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <IconTile size={40} tint={TINTS[1]}>
              <Store size={18} color={C.ink} />
            </IconTile>
            <TextInput value={bill.restaurant} onChangeText={(t) => update((b) => ({ ...b, restaurant: t }))} placeholder="ร้าน" placeholderTextColor={C.muted} accessibilityLabel="ร้าน" style={{ flex: 1, backgroundColor: C.soft, borderRadius: 12, padding: 10, color: C.ink }} />
          </View>
          <DateTimeField value={bill.date} onChange={(v) => update((b) => ({ ...b, date: v }))} />
          {FEATURES.foreignCurrency || isForeign(bill.currency) ? <CurrencyField value={bill.currency} onChange={(c) => update((b) => ({ ...b, currency: c }))} /> : null}
        </Card>

        {drafts.length > 0 && (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Archive size={16} color={C.muted} />
              <T style={{ color: C.muted, fontSize: 13 }}>ใบเสร็จที่ถ่ายเก็บไว้ {drafts.length} ใบ แตะเพื่อตรวจแล้วเอาเข้าบิล</T>
            </View>
            {drafts.map((d) => (
              <Fragment key={d.id}>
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
                  <IconButton label="ลบรูปที่เก็บไว้" onPress={() => store.removeDraft(d.id)} size={40} bg={C.surface}>
                    <Trash2 size={18} color={C.muted} />
                  </IconButton>
                </Pressable>
              </Fragment>
            ))}
          </View>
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
          <SectionTitle
            icon={<Users size={16} color={C.accentInk} />}
            title="ใครมาบ้าง"
            right={
              perms?.bill.manageMembers ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={waiting ? `ชวนเพื่อนเข้าบิล มีคนขอเข้า ${waiting} คน` : 'ชวนเพื่อนเข้าบิล'}
                  onPress={invite}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 10, borderRadius: R.pill, backgroundColor: waiting ? C.strong : C.soft }}
                >
                  <UserPlus size={16} color={waiting ? C.onStrong : C.ink} />
                  <T style={{ fontSize: 13, color: waiting ? C.onStrong : C.ink }}>{waiting ? `ขอเข้า ${waiting}` : 'ชวนเพื่อน'}</T>
                </Pressable>
              ) : bill.people.length ? (
                `${bill.people.length} คน`
              ) : undefined
            }
          />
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

        <Pressable accessibilityRole="button" onPress={() => go('charges')} style={[{ backgroundColor: C.surface, borderRadius: 20, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow]}>
          <IconTile size={40} tint={TINTS[3]}>
            <Percent size={18} color={C.ink} />
          </IconTile>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '600' }}>ค่าบริการ / ภาษี / ส่วนลด</T>
            <T style={{ color: C.muted, fontSize: 12 }}>{chargeText}</T>
          </View>
          <ChevronRight size={20} color={C.muted} />
        </Pressable>

        <View style={{ gap: 8 }}>
          <SectionTitle
            icon={<UtensilsCrossed size={16} color={C.accentInk} />}
            title={`รายการ ${bill.items.length}`}
            right={
              bill.splitMode === 'by-item' && bill.items.length > 0 ? (
                <T style={{ color: unassigned.length ? C.accentInk : C.muted, fontSize: 12 }}>
                  หารแล้ว {bill.items.length - unassigned.length} / {bill.items.length}
                </T>
              ) : undefined
            }
          />
          {bill.items.length === 0 ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => go('scan')} style={{ flex: 1, backgroundColor: C.ink, borderRadius: R.lg, padding: 16, minHeight: 110, justifyContent: 'space-between' }}>
                <Camera size={24} color={C.bg} />
                <T style={{ color: C.bg, fontWeight: '600' }}>สแกนใบเสร็จ</T>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => go('item')} style={[{ flex: 1, backgroundColor: C.surface, borderRadius: R.lg, padding: 16, minHeight: 110, justifyContent: 'space-between' }, shadow]}>
                <Pencil size={24} color={C.ink} />
                <T style={{ fontWeight: '600' }}>กรอกเอง</T>
              </Pressable>
            </View>
          ) : (
            bill.items.map((it, idx) => {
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
                <Fragment key={it.id}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => (it.lineTotal === null || bill.splitMode === 'equal' ? go('item', { itemId: it.id }) : go('share', { itemId: it.id }))}
                  onLongPress={() => go('item', { itemId: it.id })}
                  style={[{ backgroundColor: bad && bill.splitMode === 'by-item' ? C.accentSoft : C.surface, borderRadius: 20, paddingLeft: 10, paddingRight: 4, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow]}
                >
                  <IconTile size={40} tint={bad && bill.splitMode === 'by-item' ? C.surface : TINTS[idx % TINTS.length]}>
                    <T style={{ fontWeight: '700', fontSize: 13 }}>{it.qty === null ? '?' : `${it.qty}x`}</T>
                  </IconTile>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600' }} numberOfLines={1}>
                      {it.name || it.nameTh || 'ไม่มีชื่อ'}
                    </T>
                    <T style={{ fontSize: 12, color: bad ? C.accentInk : C.muted }} numberOfLines={1}>
                      {sub}
                    </T>
                  </View>
                  <T style={{ fontSize: 17 }}>{it.lineTotal === null ? '?' : fmt(it.lineTotal)}</T>
                  {perms?.items[it.id]?.delete ? (
                    <IconButton label={`ลบ ${it.name || 'รายการนี้'}`} onPress={removeItem} size={36} bg="transparent">
                      <Trash2 size={18} color={C.muted} />
                    </IconButton>
                  ) : null}
                </Pressable>
                </Fragment>
              );
            })
          )}
          {bill.items.length > 0 && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button kind="dashed" style={{ flex: 1 }} label="เพิ่มรายการ" icon={<Plus size={18} color={C.ink} />} onPress={() => go('item')} />
              <Button kind="dashed" style={{ flex: 1 }} label="สแกนเพิ่ม" icon={<Camera size={18} color={C.ink} />} onPress={() => go('scan')} />
            </View>
          )}
        </View>
      </ScrollView>

      <Companion bottom={96} mood={mood} say={say} level={tierFor(wealth).name} />

      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', gap: 10 }}>
        <Button style={{ flex: 1 }} label={ready ? 'ดูว่าใครจ่ายเท่าไหร่' : 'ใส่คนกับรายการก่อน'} disabled={!ready} onPress={() => go('summary')} />
      </View>
    </SafeAreaView>
  );
}
