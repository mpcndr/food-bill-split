import { useEffect } from 'react';
import { tierFor, useWealth } from '../../companion';
import { useStore } from '../../store';
import { Companion, type Mood } from '../Companion';
import { useCollect } from './CollectContext';

/** นังหนูบนการ์ดใหญ่ของหน้าแรก: พูดตามว่ามีใครค้างไหม ค้างเกิน 3 วันอาสาทวงคนที่ค้างนานสุดให้ วันละครั้ง */
export function HomeMascot() {
  const store = useStore();
  const wealth = useWealth();
  const { owed, owedNames, react, nag } = useCollect();
  const { flash, setFlash } = store;

  // ข้อความขอบคุณหลังโดเนท พูดครั้งเดียวแล้วลบ ถ้าได้ชุดใหม่ ใส่ชุดใหม่โชว์ไปพร้อมกัน
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 6000);
    return () => clearTimeout(t);
  }, [flash, setFlash]);

  const asked = store.nagAsked === new Date().toDateString();
  const allCollected = !owed.rows.length && owed.debtors > 0;
  const oldest = owed.rows[0];
  const askNag = !react && !flash && !asked && store.mascot.nag && store.companion === 'normal' && oldest?.days >= 3 ? oldest : null;

  const usual = (): { say: string; mood: Mood } => {
    if (owed.rows.length) {
      const names = `${owedNames.slice(0, 2).join('กับ')}${owedNames.length > 2 ? ` และอีก ${owedNames.length - 2} คน` : ''}`;
      return { mood: 'collect', say: `${names} ยังไม่โอนน้า\n${asked ? 'อยากทวงเมื่อไหร่บอกหนูน้า' : 'ให้หนูไปทวงไหม~'}` };
    }
    if (!Object.keys(store.bills).length) return { mood: 'idle', say: 'ยังไม่มีบิลเลย~ ถ่ายใบเสร็จแรกให้หนูดูหน่อย' };
    if (allCollected) return { mood: 'cheer', say: 'ไม่มีใครค้างเลย เก่งมาก~ วันนี้ไปไหนกันดี' };
    return { mood: 'idle', say: 'วันนี้มีอะไรให้หารไหม~ กดปุ่มกล้องตรงกลางได้เลย' };
  };
  const { say, mood } = react
    ? react
    : askNag
      ? { mood: 'collect' as const, say: `${askNag.name} ค้างมา ${askNag.days} วันแล้ว\nให้หนูทวงให้ไหม พี่ไม่ต้องพูดเอง` }
      : flash
        ? { mood: store.flashMood, say: flash }
        : usual();

  const actions = askNag
    ? [
        { label: 'ไว้ก่อน', onPress: store.markNagAsked },
        {
          label: 'ทวงเลย',
          primary: true,
          onPress: () => {
            store.markNagAsked();
            void nag(askNag);
          },
        },
      ]
    : undefined;
  return <Companion perch actions={actions} level={tierFor(wealth).name} mood={mood} say={say} />;
}
