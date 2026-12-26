/**
 * เก็บเงินจากหน้าแรก: ใครค้างอยู่ ทวง กดว่าได้รับแล้ว และยกเลิก
 * นังหนู การ์ดยอด และแถวคนค้างใช้ชุดเดียวกัน แต่ละส่วนเรียก useCollect() เอง
 */
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { Share } from 'react-native';
import { Alert } from '../../alert';
import { nagText, useOwed, type OwedRow } from '../../collect';
import { canShareImage, shareImage } from '../../shareImage';
import { usePayChannel, useStore } from '../../store';
import { fmt } from '../../theme';
import type { Mood } from '../Companion';

function useCollectValue() {
  const store = useStore();
  const pay = usePayChannel();
  const owed = useOwed();
  /** what นังหนู says right after something happened */
  const [react, setReact] = useState<{ say: string; mood: Mood } | null>(null);
  /** just marked as paid: the card stays a moment with only "ยกเลิก", then leaves the list */
  const [justPaid, setJustPaid] = useState<OwedRow | null>(null);
  /** the bill whose last person was just marked as paid: ask for stars once the undo card is gone */
  const [finished, setFinished] = useState<string | null>(null);
  /** the nag picture being made (drawn off screen) */
  const [nagRow, setNagRow] = useState<OwedRow | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- native view handle for view-shot
  const nagShot = useRef<any>(null);

  const flashBack = (say: string, mood: Mood) => {
    setReact({ say, mood });
    setTimeout(() => setReact(null), 3500);
  };

  const nagPicture = async (row: OwedRow) => {
    if (!(await canShareImage())) return;
    setNagRow(row);
    try {
      // let the picture render for this person before taking it
      await new Promise((r) => setTimeout(r, 150));
      await shareImage(nagShot, `ส่งรูปทวงให้ ${row.name}`);
    } catch {
      Alert.alert('ทำรูปไม่ได้', 'ข้อความทวงส่งไปแล้ว ลองส่งรูปใหม่อีกทีนะ');
    } finally {
      setNagRow(null);
    }
  };

  /** ส่งข้อความหาคนนั้นคนเดียว แล้วต่อด้วยรูปทวง (QR ใส่ยอดของคนนั้น) ถ้ามีพร้อมเพย์หรือ QR ธนาคาร */
  const nag = async (row: OwedRow) => {
    const res = await Share.share({ message: nagText(row, pay.promptpay ?? '', store.myName, store.mascot.nag) }).catch(() => null);
    if (!res || res.action === Share.dismissedAction) return;
    flashBack(`ไปทวง${row.name}ให้แล้วน้า~\nแบบน่ารัก ๆ ไม่ประจาน`, 'collect');
    if (!pay.kind) return;
    Alert.alert('ส่งรูปทวงต่อไหม', `รูปมี QR ใส่ยอด ${fmt(row.amount)} บาทไว้แล้ว ${row.name}สแกนจ่ายได้เลย`, [
      { text: 'ไม่ต้อง', style: 'cancel' },
      { text: 'ส่งรูป', onPress: () => void nagPicture(row) },
    ]);
  };

  const markPaid = (row: OwedRow) => {
    store.updateBill(row.billId, (b) => ({ ...b, paidAt: { ...(b.paidAt ?? {}), [row.personId]: new Date().toISOString() } }));
    setJustPaid(row);
    setTimeout(() => setJustPaid((j) => (j === row ? null : j)), 4000);
    if (!owed.rows.some((r) => r !== row && r.billId === row.billId)) setFinished(row.billId);
    const left = owed.rows.length - 1;
    flashBack(left > 0 ? `${row.name} โอนแล้ว เย้~\nเหลือเก็บอีก ${left} คน` : `${row.name} โอนแล้ว ครบทุกคนแล้ว~\nพี่ไม่ต้องตามใครแล้วนะ`, 'cheer');
  };

  const undoPaid = (row: OwedRow) => {
    store.updateBill(row.billId, (b) => {
      const { [row.personId]: _gone, ...rest } = b.paidAt ?? {};
      return { ...b, paidAt: rest };
    });
    setFinished(null);
    setJustPaid(null);
    setReact(null);
  };

  return { owed, owedNames: [...new Set(owed.rows.map((r) => r.name))], react, justPaid, finished, nagRow, nagShot, nag, markPaid, undoPaid };
}

const Ctx = createContext<ReturnType<typeof useCollectValue> | null>(null);

export function CollectProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useCollectValue()}>{children}</Ctx.Provider>;
}

export function useCollect() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCollect must be used inside <CollectProvider>');
  return v;
}
