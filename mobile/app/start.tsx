/**
 * ปุ่มกลางของแถบเมนู: เริ่มบิลใหม่ทุกแบบอยู่ที่เดียว
 * ถ่ายใบเสร็จ / เลือกรูปจากคลัง / กรอกเอง สร้างบิลใหม่แล้วพาไป ส่วนเข้าบิลเพื่อนพาไปหน้าใส่รหัส
 */
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Camera, ChevronRight, DoorOpen, Image as ImageIcon, Pencil } from 'lucide-react-native';
import { useStore } from '../src/store';
import { IconTile, T } from '../src/components/ui';
import { C, ON_DARK, R, shadow, TINTS } from '../src/theme';

export default function StartSheet() {
  const store = useStore();
  const start = (how: 'camera' | 'library' | 'manual') => {
    const b = store.createBill();
    store.setOnboarded();
    router.back();
    router.push({ pathname: '/bill/[id]', params: { id: b.id } });
    if (how !== 'manual') router.push({ pathname: '/bill/[id]/scan', params: { id: b.id, ...(how === 'library' ? { from: 'library' } : {}) } });
    else router.push({ pathname: '/bill/[id]/people', params: { id: b.id } });
  };
  const Row = ({ icon, title, sub, tint, onPress }: { icon: ReactNode; title: string; sub: string; tint: string; onPress: () => void }) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: 20, padding: 12 }, shadow]}>
      <IconTile size={44} tint={tint}>{icon}</IconTile>
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '600' }}>{title}</T>
        <T style={{ color: C.muted, fontSize: 13 }}>{sub}</T>
      </View>
      <ChevronRight size={18} color={C.muted} />
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, padding: 18, gap: 10 }}>
      <T style={{ fontSize: 20, fontWeight: '700', marginBottom: 2 }}>เริ่มบิลใหม่</T>
      <Pressable accessibilityRole="button" onPress={() => start('camera')} style={{ backgroundColor: C.ink, borderRadius: R.lg, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: ON_DARK.line, alignItems: 'center', justifyContent: 'center' }}>
          <Camera size={26} color={C.onStrong} />
        </View>
        <View style={{ flex: 1 }}>
          <T style={{ color: C.onStrong, fontWeight: '700', fontSize: 17 }}>ถ่ายใบเสร็จ</T>
          <T style={{ color: ON_DARK.muted, fontSize: 13 }}>บิลยาวถ่ายต่อเป็นช่วงได้</T>
        </View>
      </Pressable>
      <Row icon={<ImageIcon size={20} color={C.ink} />} title="เลือกรูปจากคลัง" sub="รูปใบเสร็จที่ถ่ายไว้แล้ว" tint={TINTS[4]} onPress={() => start('library')} />
      <Row icon={<Pencil size={20} color={C.ink} />} title="กรอกเอง" sub="ไม่มีใบเสร็จก็หารได้" tint={TINTS[3]} onPress={() => start('manual')} />
      <Row
        icon={<DoorOpen size={20} color={C.ink} />}
        title="เข้าบิลของเพื่อน"
        sub="ใส่รหัส 6 ตัวที่เพื่อนส่งมา"
        tint={TINTS[2]}
        onPress={() => {
          router.back();
          router.push('/join');
        }}
      />
    </View>
  );
}
