import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { usePayChannel, useStore } from '../../store';
import { C, R, shadow } from '../../theme';
import { mascotSource } from '../Companion';
import { T } from '../ui';

/** V8 แบบ 2: ยังไม่มีช่องทางรับเงิน เตือนจนกว่าจะใส่ กด "ไว้ก่อน" แล้ววันนี้ไม่เตือนอีก */
export function PayoutReminder() {
  const store = useStore();
  const pay = usePayChannel();
  if (!store.tutorialSeen || pay.kind || store.payCardSnooze === new Date().toDateString()) return null;
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1.5, borderColor: C.accentSoft }, shadow]}>
      {store.companion !== 'hidden' ? <Image source={mascotSource('beg')} resizeMode="contain" accessible={false} style={{ width: 64, height: 60 }} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontSize: 15, fontWeight: '500' }}>ใส่ช่องทางรับเงินก่อนน้า</T>
        <T style={{ fontSize: 12, color: C.muted }}>ไม่งั้นพี่เป็นคนออกเงินในบิลไม่ได้ เพื่อนไม่รู้จะโอนไปไหน</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/payout')} style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.strong, justifyContent: 'center' }}>
            <T style={{ color: C.onStrong, fontSize: 14, fontWeight: '500' }}>ใส่เลย</T>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={store.snoozePayCard} style={{ minHeight: 40, paddingHorizontal: 10, justifyContent: 'center' }}>
            <T style={{ color: C.muted, fontSize: 13 }}>ไว้ก่อน</T>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
