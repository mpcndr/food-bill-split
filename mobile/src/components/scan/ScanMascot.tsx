import { Companion, type Mood } from '../Companion';
import { useScan } from './ScanContext';

export function ScanMascot() {
  const { step, parsed, error, unclear, sections, check } = useScan();

  const reviewSay = () => {
    if (parsed?.notReceipt) return 'อันนี้ไม่ใช่ใบเสร็จนะ หนูไม่เอาเข้ารายการ ถ่ายใบเสร็จมาใหม่น้า';
    if (parsed?.items.length && parsed.total.value === null) return 'ยังไม่เจอยอดรวมเลย บิลยาวใช่ไหม ถ่ายช่วงต่อไปได้เลย~';
    if (unclear) return `มี ${unclear} รายการที่หนูอ่านไม่ชัด (สีชมพู) ช่วยดูหน่อยน้า`;
    if (sections > 1 && check?.gap != null && Math.abs(check.gap) < 0.01) return `ต่อครบ ${sections} ช่วงแล้ว ยอดตรงเป๊ะ!`;
    return 'อ่านครบแล้ว! ดูอีกทีแล้วกดใช้ได้เลย';
  };
  const say =
    step === 'reading'
      ? 'แป๊บนะ หนูกำลังอ่าน~ ไม่อยากรอก็กดเก็บไว้ก่อนได้น้า'
      : step === 'review'
        ? reviewSay()
        : error
          ? `อ่านไม่ได้: ${error}`
          : 'วางใบเสร็จบนพื้นเรียบ แสงพอ ไม่เอียงนะคะ';
  const mood: Mood = step === 'reading' ? 'peek' : error ? 'tired' : unclear || parsed?.notReceipt ? 'worry' : step === 'review' ? 'cheer' : 'idle';
  return <Companion bottom={step === 'review' ? 96 : 20} mood={mood} say={say} />;
}
