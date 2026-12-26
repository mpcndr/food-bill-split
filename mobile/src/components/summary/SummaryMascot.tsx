import { useEffect, useState } from 'react';
import { useOpenBill } from '../../bill/useOpenBill';
import { countOpen, tierFor, useCheeky, useWealth } from '../../companion';
import { Companion, COMPANION_BOTTOM, type Mood } from '../Companion';
import { useSummary } from './SummaryContext';

/** cheeky poses (once a day each): totals that don't add up, or opening the same summary again and again */
export function SummaryMascot() {
  const { bill } = useOpenBill();
  const { clean, canSend } = useSummary();
  const wealth = useWealth();
  // นับหลังหน้าขึ้นจริงเท่านั้น React วาดรอบแรกซ้ำได้ ถ้านับตอนวาดจะนับเกิน
  const [opens, setOpens] = useState(0);
  useEffect(() => setOpens(countOpen(`summary:${bill.id}`)), [bill.id]);
  const laugh = useCheeky('laugh', !clean);
  const eyeroll = useCheeky('eyeroll', clean && opens >= 3);
  const mood: Mood = laugh ? 'laugh' : eyeroll ? 'eyeroll' : 'cheer';
  const say = !clean
    ? laugh
      ? 'คิกคิก ยอดไม่ตรงอ่ะ ใครพิมพ์เนี่ย~\nลองดูจุดที่หนูทำสีไว้น้า'
      : 'ยังมีจุดที่ต้องดูนิดนึงน้า'
    : eyeroll
      ? 'เปิดดูอีกแล้ว…\nยอดเท่าเดิมแหละค่ะคุณ'
      : canSend
        ? 'ยอดตรงเป๊ะ! ส่งให้เพื่อนได้เลยน้า'
        : 'ยอดตรงเป๊ะ! รอคนสร้างบิลส่งยอดน้า';
  return <Companion bottom={COMPANION_BOTTOM} mood={mood} say={say} level={tierFor(wealth).name} />;
}
