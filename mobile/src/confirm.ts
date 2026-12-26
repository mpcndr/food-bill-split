import { Alert } from './alert';

/** ถามก่อนทำสิ่งที่ย้อนไม่ได้: ปุ่มซ้ายยกเลิก ปุ่มขวาสีแดง */
export function confirmAction(title: string, message: string, action: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: 'ยกเลิก', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}
