/**
 * รูป QR รับเงินจากแอปธนาคาร: เลือกรูป เก็บไว้ในเครื่อง แล้วอ่าน QR ในรูป
 * อ่านได้ = ส่ง QR ที่วาดใหม่คม ๆ (QR ไทยใส่ยอดให้แต่ละคนได้) / อ่านไม่ได้ = ส่งทั้งรูป
 * ใช้ทั้งหน้า "ช่องทางรับเงิน" ในแท็บฉัน และหน้าสรุปบิล
 */
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { scanFromURLAsync } from 'expo-camera';
import { savePayQr } from './drafts';

export async function pickBankQr(setPayQr: (uri: string | null, data?: string | null) => void): Promise<void> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return;
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, base64: true });
  const a = res.canceled ? null : res.assets?.[0];
  if (!a?.base64) return;
  const uri = savePayQr(a.base64);
  let data: string | null = null;
  try {
    const found = await scanFromURLAsync(uri, ['qr']);
    data = found[0]?.data ?? null;
  } catch {
    data = null;
  }
  setPayQr(uri, data);
  if (!data) Alert.alert('หา QR ในรูปไม่เจอ', 'หนูจะส่งรูปนี้ไปทั้งรูปแทน ถ้าอยากได้ QR คม ๆ ลองใช้รูปที่เห็น QR ชัด ไม่โดนตัด');
}
