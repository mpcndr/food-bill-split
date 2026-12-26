import { useCallback, useMemo, useState, Fragment } from 'react';
import { AppState, Image, Pressable, ScrollView, View } from 'react-native';
import { Alert } from '../../../src/alert';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Archive, Camera, ChevronRight, List, Lock, Pencil, Plus, ReceiptText, Trash2, UserPlus, Users } from 'lucide-react-native';
import { chargeNote, computeSplit, currencyInfo, formatDateTime, isForeign, toThb } from '@bill/shared';
import { useBill, useStore } from '../../../src/store';
import { BillFinish } from '../../../src/components/BillFinish';
import { MissingBill } from '../../../src/components/MissingBill';
import { roomsApi } from '../../../src/api';
import { AvatarStack, Button, Header, IconButton, IconTile, SectionTitle, T } from '../../../src/components/ui';
import { Companion, type Mood } from '../../../src/components/Companion';
import { tierFor, useCheeky, useWealth } from '../../../src/companion';
import { progressOf } from '../../../src/collect';
import { BillSteps } from '../../../src/components/BillSteps';
import { Dashed, ReceiptCard, Stamp } from '../../../src/components/Receipt';
import { C, fmt, ON_DARK, R, shadow, TINTS } from '../../../src/theme';

/** รายการที่โชว์ก่อนกด "ดูทั้งหมด" */
const PREVIEW = 3;

export default function BillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms, syncError } = useBill(id);
  const store = useStore();
  const wealth = useWealth();
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  // shared bill: take the latest copy each time the screen shows; owner: how many friends are waiting
  const [waiting, setWaiting] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [askClose, setAskClose] = useState(false);
  const shared = !!bill && Object.keys(bill.members ?? {}).length > 0;
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      const owner = !!perms?.bill.manageMembers;
      const check = () => {
        if (AppState.currentState !== 'active') return;
        // เพื่อนเข้าบิลเองจากลิงก์ หรือเลือกว่าหารอะไร ให้เห็นโดยไม่ต้องออกแล้วเข้าใหม่
        if (shared) void store.refreshBill(id);
        if (!owner) return;
        roomsApi
          .members(id)
          .then((m) => {
            setWaiting(m.filter((x) => x.role === 'pending').length);
            if (!shared && m.length > 1) void store.refreshBill(id);
          })
          .catch(() => undefined);
      };
      check();
      if (!shared && !owner) return;
      const t = setInterval(check, 10000);
      return () => clearInterval(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, shared, perms?.bill.manageMembers]),
  );
  // cheeky pose: a dish nobody ate yet (once a day)
  const inspect = useCheeky('inspect', !!bill && !!split && bill.splitMode === 'by-item' && split.items.some((s) => !s.ok));
  if (!store.ready) return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} />;
  if (!bill || !split) return <MissingBill id={id} />;

  const invite = () => (store.myName ? go('invite') : router.push({ pathname: '/profile', params: { then: `/bill/${bill.id}/invite` } }));
  const go = (screen: 'people' | 'item' | 'share' | 'summary' | 'done' | 'scan' | 'invite' | 'details' | 'charges', extra: Record<string, string> = {}) =>
    router.push({ pathname: `/bill/[id]/${screen}`, params: { id: bill.id, ...extra } });

  const name = (pid: string) => bill.people.find((p) => p.id === pid)?.name ?? '';
  /** amounts in the receipt's own currency */
  const money = (n: number) => (isForeign(bill.currency) ? `${currencyInfo(bill.currency.code).symbol}${fmt(n)}` : `${fmt(n)} ฿`);
  const drafts = Object.values(store.drafts).filter((d) => d.billId === bill.id).sort((a, b) => a.createdAt - b.createdAt);
  const unassigned = bill.items.filter((i) => split.items.find((s) => s.itemId === i.id && !s.ok));
  const ready = bill.people.length > 1 && bill.items.length > 0;
  const matched = split.statedTotal !== null && Math.abs(split.grandTotal - split.statedTotal) < 0.005;
  const progress = progressOf(bill, perms, store.myName);
  const closed = !!bill.closedAt;
  const canClose = progress.stage === 'done' && !closed && !!perms?.bill.collector;
  // V5Bill: รายการโชว์แค่ไม่กี่อันแรก เว้นแต่กด "ดูทั้งหมด" หรือยังมีจานที่ต้องเลือกคนกิน
  const allShown = showAll || bill.items.length <= PREVIEW || (bill.splitMode === 'by-item' && unassigned.length > 0);
  const shownItems = allShown ? bill.items : bill.items.slice(0, PREVIEW);

  let mood: Mood = 'idle';
  let say: string;
  if (bill.people.length < 2) say = 'เริ่มจากใส่ชื่อเพื่อนก่อนน้า แล้วค่อยเอาใบเสร็จมาให้หนูดู~';
  else if (!bill.items.length) say = 'สแกนใบเสร็จหรือกรอกรายการได้เลย หนูรออยู่~';
  else if (unassigned.length && bill.splitMode === 'by-item') {
    mood = inspect ? 'inspect' : 'worry';
    say = inspect
      ? `${unassigned[0].name || 'รายการนี้'} ใครแอบหนีไม่ยอมหาร ฮึ\nแตะเพื่อเลือกคนหารได้เลย`
      : `${unassigned[0].name || 'รายการหนึ่ง'} ยังไม่มีคนหารนะ แตะเพื่อเลือกได้เลย`;
  } else if (progress.stage === 'done') {
    mood = 'cheer';
    say = closed ? 'บิลนี้จบสวย~' : canClose ? 'เก็บครบทุกคนแล้ว เย้~\nเงินเข้าครบก็กดปิดจ็อบได้เลย' : 'ทุกคนโอนครบแล้ว รอคนออกเงินปิดจ็อบน้า';
  } else if (progress.stage === 'collect') {
    mood = 'collect';
    say = progress.owed.length ? `${progress.owed.map((d) => d.name).join(', ')} ยังไม่โอนน้า
ให้หนูไปทวงจากหน้าแรกได้` : 'ส่งยอดแล้ว รอเพื่อนโอนน้า~';
  } else if (matched) {
    mood = 'cheer';
    say = 'ตรงเป๊ะ! เหลือส่งยอดเข้าไลน์อีกขั้นเดียว';
  } else say = bill.splitMode === 'equal' ? 'หารเท่ากันง่ายสุด! แต่คนใช้น้อยอาจไม่แฮปปี้นะ~' : 'หารครบแล้ว ดูยอดได้เลย~';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header
        title={bill.title || 'บิลใหม่'}
        subtitle={bill.date ? bill.date.split(' ')[0] : bill.restaurant || undefined}
        right={closed ? undefined : (
          <IconButton label="รายละเอียดบิล แก้ชื่อ สถานที่ วันที่ วิธีหาร ค่าบริการ" onPress={() => go('details')} bg={C.surface}>
            <Pencil size={20} color={C.ink} />
          </IconButton>
        )}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200, gap: 14 }} keyboardShouldPersistTaps="handled">
        <BillSteps progress={progress} />
        {(syncError || (!closed && perms?.role !== 'owner')) && (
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
        {/* v6: ยอดรวมเป็นใบเสร็จสีเข้มขอบฉีก นังหนูนั่งบนขอบบน ไม่มีป้ายใต้เท้าน้อง */}
        <ReceiptCard
          color={C.ink}
          style={{ marginTop: store.companion === 'hidden' ? 0 : 30 }}
          perch={<Companion perch mood={mood} say={say} level={tierFor(wealth).name} />}
        >
          {closed ? <Stamp label="ปิดจ็อบ" date={formatDateTime(new Date(bill.closedAt!)).split(' ')[0]} color={C.okOnInk} bg={C.ink} size={86} style={{ position: 'absolute', right: 14, top: 24, zIndex: 1 }} /> : null}
          <T style={{ color: ON_DARK.muted, fontSize: 14 }}>รวมทั้งบิล</T>
          {/* the whole bill, even while some dishes have nobody on them yet */}
          <T style={{ color: C.onStrong, fontSize: 34, fontWeight: '500', fontVariant: ['tabular-nums'] }}>{money(split.billTotal)}</T>
          {isForeign(bill.currency) ? <T style={{ color: ON_DARK.muted, fontSize: 13 }}>ประมาณ {fmt(toThb(split.billTotal, bill.currency))} ฿</T> : null}
          {Math.abs(split.billTotal - split.grandTotal) >= 0.005 ? <T style={{ color: ON_DARK.muted, fontSize: 13 }}>หารแล้ว {money(split.grandTotal)}</T> : null}
          {/* ตรงกับใบเสร็จ: นังหนูบอกเอง ไม่มีป้าย; ไม่ตรงต้องเห็นเสมอ แม้ซ่อนนังหนู */}
          {split.statedTotal !== null && !matched ? <T style={{ color: C.coin, fontSize: 13 }}>ใบเสร็จเขียน {money(split.statedTotal)} ยังไม่ตรง</T> : null}
          <Dashed color={ON_DARK.line} />
          {/* V8 แบบ C: ค่าบริการ / VAT บรรทัดเดียว แตะเพื่อดูหรือแก้ในแผ่น */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${chargeNote(bill)} แตะเพื่อดูหรือแก้`}
            disabled={closed}
            onPress={() => go('charges')}
            hitSlop={6}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 36 }}
          >
            <T style={{ color: ON_DARK.muted, fontSize: 13, flex: 1 }} numberOfLines={2}>
              {chargeNote(bill)}
            </T>
            {closed ? null : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <T style={{ color: C.onStrong, fontSize: 13, fontWeight: '500' }}>{bill.charges.length ? 'ดู / แก้' : 'เพิ่ม'}</T>
                <ChevronRight size={14} color={C.onStrong} />
              </View>
            )}
          </Pressable>
          <Dashed color={ON_DARK.line} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
            {/* who is in this bill: faces, +n past five, tap to see or change */}
            <Pressable accessibilityRole="button" accessibilityLabel={`คนในบิล ${bill.people.map((p) => p.name).join(', ')} ${closed ? '' : 'แตะเพื่อแก้'}`} disabled={closed} onPress={() => go('people')} hitSlop={8}>
              {bill.people.length ? (
                <AvatarStack names={bill.people.map((p) => p.name)} size={26} max={5} ring={C.ink} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Users size={14} color={ON_DARK.muted} />
                  <T style={{ color: ON_DARK.muted, fontSize: 13 }}>ยังไม่มีคน</T>
                </View>
              )}
            </Pressable>
            <T style={{ color: ON_DARK.muted, fontSize: 13 }}>
              {bill.people.length ? `${bill.people.length} คน, ` : ''}
              {bill.items.length} รายการ
            </T>
          </View>
        </ReceiptCard>

        {waiting > 0 ? (
          <Pressable accessibilityRole="button" onPress={invite} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.accentSoft, borderRadius: R.md, padding: 12 }}>
            <UserPlus size={18} color={C.accentInk} />
            <T style={{ flex: 1, color: C.accentInk, fontSize: 14 }}>มีเพื่อนขอเข้าบิล {waiting} คน แตะเพื่ออนุมัติ</T>
            <ChevronRight size={18} color={C.accentInk} />
          </Pressable>
        ) : null}
        {bill.people.length < 2 && !closed ? <Button kind="dashed" label="เพิ่มเพื่อนที่มาด้วย" icon={<Plus size={20} color={C.ink} />} onPress={() => go('people')} /> : null}
        {drafts.length > 0 && !closed && (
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


        <View style={{ gap: 8 }}>
          <SectionTitle
            icon={<List size={16} color={C.accentInk} />}
            title={`รายการ ${bill.items.length}`}
            right={
              // V5Bill: แค่ "ดูทั้งหมด" ถ้ายังมีจานที่ไม่มีใครกิน บอกจำนวนแทน (และโชว์ทุกรายการ)
              bill.splitMode === 'by-item' && unassigned.length ? (
                <T style={{ color: C.accentInk, fontSize: 12 }}>ยังไม่มีคนหาร {unassigned.length}</T>
              ) : bill.items.length > PREVIEW ? (
                <Pressable accessibilityRole="button" onPress={() => setShowAll((v) => !v)} hitSlop={10} style={{ minHeight: 32, justifyContent: 'center' }}>
                  <T style={{ color: C.accentInk, fontSize: 13 }}>{showAll ? 'ย่อ' : 'ดูทั้งหมด'}</T>
                </Pressable>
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
            shownItems.map((it, idx) => {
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
                      : 'ยังไม่มีคนหาร แตะเพื่อเลือก';
              /** ใต้ชื่อ: คำแปล และตัวเลือกจากใบเสร็จ */
              const detail = [it.name ? it.nameTh : '', it.note].filter(Boolean).join(' · ');
              const removeItem = () =>
                Alert.alert('ลบรายการนี้?', it.name || it.nameTh || 'ไม่มีชื่อ', [
                  { text: 'ยกเลิก', style: 'cancel' },
                  { text: 'ลบ', style: 'destructive', onPress: () => update((b) => ({ ...b, items: b.items.filter((x) => x.id !== it.id) })) },
                ]);
              return (
                <Fragment key={it.id}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => (closed ? go('share', { itemId: it.id }) : it.lineTotal === null || bill.splitMode === 'equal' ? go('item', { itemId: it.id }) : go('share', { itemId: it.id }))}
                  onLongPress={() => (closed ? undefined : go('item', { itemId: it.id }))}
                  style={[{ backgroundColor: bad && bill.splitMode === 'by-item' ? C.accentSoft : C.surface, borderRadius: 20, paddingLeft: 10, paddingRight: perms?.items[it.id]?.delete ? 4 : 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow]}
                >
                  <IconTile size={40} tint={bad && bill.splitMode === 'by-item' ? C.surface : TINTS[idx % TINTS.length]}>
                    <T style={{ fontWeight: '700', fontSize: 13 }}>{it.qty === null ? '?' : `${it.qty}x`}</T>
                  </IconTile>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600' }} numberOfLines={1}>
                      {it.name || it.nameTh || 'ไม่มีชื่อ'}
                    </T>
                    {detail ? (
                      <T style={{ fontSize: 13, color: C.muted }} numberOfLines={2}>
                        {detail}
                      </T>
                    ) : null}
                    <T style={{ fontSize: 12, color: bad ? C.accentInk : C.muted }} numberOfLines={2}>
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
          {bill.items.length > 0 && allShown && !closed && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button kind="dashed" style={{ flex: 1 }} label="เพิ่มรายการ" icon={<Plus size={18} color={C.ink} />} onPress={() => go('item')} />
              <Button kind="dashed" style={{ flex: 1 }} label="สแกนเพิ่ม" icon={<Camera size={18} color={C.ink} />} onPress={() => go('scan')} />
            </View>
          )}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', gap: 10 }}>
        {progress.stage === 'done' ? (
          <>
            <Button kind={canClose ? 'secondary' : 'primary'} style={{ flex: 1 }} label="ดูใบสรุปบิล" icon={<ReceiptText size={20} color={C.onStrong} />} onPress={() => go('done')} />
            {canClose ? <Button style={{ flex: 1 }} label="ปิดจ็อบ" icon={<Lock size={18} color={C.onStrong} />} onPress={() => setAskClose(true)} /> : null}
          </>
        ) : (
          <Button style={{ flex: 1 }} label={ready ? 'ดูว่าใครจ่ายเท่าไหร่' : 'ใส่คนกับรายการก่อน'} disabled={!ready} onPress={() => go('summary')} />
        )}
      </View>
      <BillFinish billId={bill.id} ask={askClose} onAsked={() => setAskClose(false)} />
    </SafeAreaView>
  );
}
