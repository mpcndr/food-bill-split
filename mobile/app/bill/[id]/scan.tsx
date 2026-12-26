/** สแกนใบเสร็จ: การทำงานอยู่ใน ScanContext หน้าตาของแต่ละขั้นอยู่ใน src/components/scan */
import { useLocalSearchParams } from 'expo-router';
import { ReceiptCamera } from '../../../src/components/ReceiptCamera';
import { ReceiptCropper } from '../../../src/components/ReceiptCropper';
import { ScanProvider, useScan } from '../../../src/components/scan/ScanContext';
import { ScanMascot } from '../../../src/components/scan/ScanMascot';
import { ScanPick } from '../../../src/components/scan/ScanPick';
import { ScanReview } from '../../../src/components/scan/ScanReview';
import { Header, Screen } from '../../../src/components/ui';
import { useBill } from '../../../src/store';
import { fmt } from '../../../src/theme';

export default function ScanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!useBill(id).bill) return null;
  return (
    <ScanProvider>
      <ScanSteps />
    </ScanProvider>
  );
}

function ScanSteps() {
  const { step, picked, parsed, sections, overlapRows, read, cancelCrop, cancelCamera, pickLibrary } = useScan();
  if (step === 'crop' && picked) return <ReceiptCropper photo={picked} onDone={read} onCancel={cancelCrop} />;
  if (step === 'camera') {
    const overlap = overlapRows?.map((i) => `${i.name}  ${i.lineTotal === null ? '' : fmt(i.lineTotal)}`);
    return <ReceiptCamera onCapture={read} onLibrary={pickLibrary} onCancel={cancelCamera} section={overlap ? { n: sections + 1, overlap } : undefined} />;
  }
  const review = step === 'review' && parsed;
  return (
    <Screen>
      <Header title={!review ? 'สแกนใบเสร็จ' : review.notReceipt ? 'ไม่ใช่ใบเสร็จ' : `อ่านได้ ${review.items.length} รายการ`} />
      {review ? <ScanReview /> : <ScanPick />}
      <ScanMascot />
    </Screen>
  );
}
