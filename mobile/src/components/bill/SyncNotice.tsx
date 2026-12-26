import { useOpenBill } from '../../bill/useOpenBill';
import { C } from '../../theme';
import { Notice } from '../ui';

/** บอกเมื่อซิงก์ไม่ได้ หรือเมื่อเราไม่ใช่เจ้าของบิล (ทำได้แค่บางอย่าง) */
export function SyncNotice() {
  const { perms, syncError, closed } = useOpenBill();
  if (syncError) return <Notice tone="pink">{`ยังซิงก์ไม่ได้: ${syncError} ปุ่มลบจะใช้ได้เมื่อเซิร์ฟเวอร์ยืนยันสิทธิ์`}</Notice>;
  if (closed || perms?.role === 'owner') return null;
  const text = !perms ? 'กำลังเช็กสิทธิ์กับเซิร์ฟเวอร์…' : perms.role === 'editor' ? 'คุณเป็นสมาชิก: เพิ่มรายการได้ แก้/ลบได้เฉพาะที่คุณเพิ่ม' : 'รอเจ้าของบิลอนุมัติก่อนนะ';
  return <Notice color={C.muted}>{text}</Notice>;
}
