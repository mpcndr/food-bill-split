/**
 * ที่อยู่กลับเข้าแอปหลังเข้าสู่ระบบด้วย LINE / Google (khotan://auth?code=…)
 * ปกติหน้าโปรไฟล์รับ code ไปเองจากหน้าต่างเข้าสู่ระบบ บางเครื่อง Android เปิดลิงก์นี้เป็นหน้าในแอปด้วย
 * หน้านี้แค่ถอยกลับไปที่เดิม ไม่ใช้ code ซ้ำ
 */
import { useEffect } from 'react';
import { router } from 'expo-router';

export default function AuthReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return null;
}
