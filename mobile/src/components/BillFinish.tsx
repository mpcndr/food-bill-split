/**
 * จบบิล: คนออกเงินยืนยันครบทุกคน -> ถามว่าเงินเข้าครบแล้วใช่ไหม -> ปิดบิล (ดูได้อย่างเดียว ย้อนไม่ได้) -> แผ่นให้ดาว/ทิป
 * วางไว้ในทุกหน้าที่บิลจบได้ (หน้าแรก หน้าบิล ใครจ่ายเท่าไหร่ ใบรับเงิน ใบสรุป) ขึ้นเฉพาะหน้าที่เปิดอยู่ และเฉพาะคนออกเงิน
 */
import { useEffect, useState } from 'react';
import { Image, Modal, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { splitInThb } from '../companion';
import { progressOf } from '../collect';
import { useBill, useStore } from '../store';
import { C, fmt, R } from '../theme';
import { mascotSource } from './Companion';
import { TipSheet } from './TipSheet';
import { Button, T } from './ui';

/** กด "ยังก่อน" แล้ว ไม่ถามเองอีกจนกว่าจะเปิดแอปใหม่ (ปุ่มปิดบิลในหน้าบิลยังกดได้) */
const later = new Set<string>();

export function BillFinish({ billId, delay = 700, ask = false, onAsked }: { billId: string; delay?: number; ask?: boolean; onAsked?: () => void }) {
  const { bill, perms, update } = useBill(billId);
  const store = useStore();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [closing, setClosing] = useState(false);
  const [rating, setRating] = useState(false);
  const progress = bill ? progressOf(bill, perms, store.myName) : null;
  const mine = !!perms?.bill.collector;
  const wantsClose = focused && mine && progress?.stage === 'done' && !bill?.closedAt && (ask || !later.has(billId));
  const wantsRate = focused && mine && !!bill?.closedAt && store.mascot.show && store.mascot.tip && store.rated?.[billId] === undefined;

  useEffect(() => {
    if (!wantsClose) return setClosing(false);
    const t = setTimeout(() => setClosing(true), ask ? 0 : delay);
    return () => clearTimeout(t);
  }, [wantsClose, ask, delay]);
  useEffect(() => {
    if (!wantsRate) return;
    // iOS เปิดแผ่นใหม่ไม่ได้ถ้าแผ่นเก่ายังปิดไม่เสร็จ
    const t = setTimeout(() => setRating(true), 700);
    return () => clearTimeout(t);
  }, [wantsRate]);
  if (!bill || !progress) return null;

  const notYet = () => {
    later.add(billId);
    setClosing(false);
    onAsked?.();
  };
  const close = () => {
    setClosing(false);
    onAsked?.();
    update((b) => ({ ...b, payerId: progress.payerId, closedAt: new Date().toISOString() }));
  };
  const got = splitInThb(bill).people.filter((p) => p.personId !== progress.payerId).reduce((a, p) => a + p.total, 0);

  return (
    <>
      <Modal visible={closing} transparent animationType="slide" onRequestClose={notYet}>
        <View style={{ flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' }}>
          <View accessibilityViewIsModal style={{ backgroundColor: C.surface, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, padding: 20, paddingTop: 24, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 14, alignItems: 'center' }}>
            {store.mascot.show ? <Image source={mascotSource('money')} resizeMode="contain" accessible={false} style={{ width: 124, height: 100 }} /> : null}
            <View style={{ alignItems: 'center', gap: 4 }}>
              <T style={{ fontSize: 22, fontWeight: '500', textAlign: 'center' }}>เงินเข้าครบแล้วใช่ไหม</T>
              <T style={{ fontSize: 15, color: C.muted, textAlign: 'center' }}>{`${progress.debtors} คน รวม ${fmt(got)} ฿`}</T>
            </View>
            <T style={{ alignSelf: 'stretch', backgroundColor: C.soft, borderRadius: R.sm, overflow: 'hidden', padding: 12, fontSize: 13, textAlign: 'center' }}>
              ปิดจ็อบแล้วจะดูได้อย่างเดียว แก้ เพิ่มรายการ หรือสแกนเพิ่มไม่ได้อีก
            </T>
            <Button label="ครบแล้ว ปิดจ็อบ" onPress={close} style={{ alignSelf: 'stretch' }} />
            <Button kind="secondary" label="ยังก่อน" onPress={notYet} style={{ alignSelf: 'stretch', minHeight: 48 }} />
          </View>
        </View>
      </Modal>
      <TipSheet billId={billId} headline={`${bill.title || bill.restaurant || 'บิลนี้'} ปิดจ็อบแล้ว`} visible={rating} onClose={() => setRating(false)} />
    </>
  );
}
