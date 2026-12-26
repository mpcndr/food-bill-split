/** ถ่ายส่วนหนึ่งของจอเป็นรูป PNG แล้วเปิดหน้าส่งของระบบ บนเว็บใช้ shareImage.web.ts */
import type { RefObject } from 'react';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

export const canShareImage = () => Sharing.isAvailableAsync();

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- native view handle for view-shot
export async function shareImage(ref: RefObject<any>, title: string): Promise<void> {
  const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
}
