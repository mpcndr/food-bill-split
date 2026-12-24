/**
 * หน้าบอกปัญหาแบบเต็มจอ: 404 หาไม่เจอ, 500 แอปหรือเซิร์ฟเวอร์มีปัญหา, 400 ข้อมูลไม่ถูกต้อง
 * ใช้เมื่อไม่มีอะไรให้แสดงแล้วเท่านั้น ถ้าหน้ายังใช้ต่อได้ ให้บอกในหน้าเดิม
 * message = ข้อความจากเซิร์ฟเวอร์ ใช้แทนข้อความในไฟล์นี้ (ในนี้มีไว้ตอนถามเซิร์ฟเวอร์ไม่ได้ เช่น เน็ตหลุดหรือแอปพัง)
 *
 * ห้ามเรียก useStore / Companion / CompanionBody ในไฟล์นี้: ErrorBoundary ของ app/_layout.tsx
 * อยู่นอก StoreProvider ถ้าเรียกแล้วหน้าบอกปัญหาจะพังซ้ำ
 */
import { Image, ScrollView, View, type ImageSourcePropType } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C } from '../theme';
import { Dashed, TornEdge } from './Receipt';
import { Button, T } from './ui';

export type ErrorKind = 'notFound' | 'billNotFound' | 'noAccess' | 'offline' | 'server' | 'crash' | 'badRequest';

const COPY: Record<ErrorKind, { title: string; body: string; say: string; img: ImageSourcePropType }> = {
  notFound: {
    title: 'ไม่เจอหน้านี้',
    body: 'ลิงก์อาจไม่ครบ หรือหน้านี้ไม่มีแล้ว',
    say: 'หนูหาจนทั่วแล้ว ไม่มีจริง ๆ น้า',
    img: require('../../assets/mascot/inspect.png'),
  },
  billNotFound: {
    title: 'ไม่เจอบิลนี้',
    body: 'บิลอาจถูกลบไปแล้ว หรือคุณยังไม่ได้เข้าบิลนี้ ถ้าเพื่อนส่งรหัสมา ใส่รหัสเพื่อขอเข้าบิลได้',
    say: 'บิลนี้ไม่อยู่กับหนูน้า',
    img: require('../../assets/mascot/inspect.png'),
  },
  noAccess: {
    title: 'ยังเปิดบิลนี้ไม่ได้',
    body: 'คุณยังไม่ได้เข้าบิลนี้',
    say: 'ต้องให้เจ้าของบิลเปิดประตูก่อนน้า',
    img: require('../../assets/mascot/peek.png'),
  },
  offline: {
    title: 'ต่อเซิร์ฟเวอร์ไม่ได้',
    body: 'เช็กเน็ตแล้วลองใหม่อีกครั้ง',
    say: 'หนูโทรไปแล้ว ไม่มีคนรับเลย',
    img: require('../../assets/mascot/worry.png'),
  },
  server: {
    title: 'เซิร์ฟเวอร์มีปัญหา',
    body: 'ไม่ได้เกิดจากคุณ รอสักครู่แล้วลองใหม่',
    say: 'หนูขอเวลาแป๊บนึงน้า',
    img: require('../../assets/mascot/worry.png'),
  },
  crash: {
    title: 'แอปสะดุด',
    body: 'บิลที่บันทึกในเครื่องแล้วยังอยู่ กดลองใหม่เพื่อเปิดอีกครั้ง',
    say: 'หนูสะดุดล้ม ขอลุกแป๊บน้า',
    img: require('../../assets/mascot/worry.png'),
  },
  badRequest: {
    title: 'ข้อมูลไม่ถูกต้อง',
    body: 'ข้อมูลที่ส่งมาไม่ครบหรืออ่านไม่ได้ กลับไปเช็กแล้วลองใหม่',
    say: 'หนูอ่านอันนี้ไม่ออกน้า',
    img: require('../../assets/mascot/peek.png'),
  },
};

export interface ErrorAction {
  label: string;
  onPress: () => void;
}

export function ErrorScreen({ kind, message, primary, secondary, mascot = true }: { kind: ErrorKind; message?: string; primary: ErrorAction; secondary?: ErrorAction; mascot?: boolean }) {
  const e = COPY[kind];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        {mascot ? (
          <View style={{ alignItems: 'center', marginBottom: -14, zIndex: 1 }}>
            <Image source={e.img} resizeMode="contain" style={{ width: 156, height: 120 }} accessible={false} />
          </View>
        ) : null}
        <TornEdge color={C.surface} top />
        <View style={{ backgroundColor: C.surface, paddingHorizontal: 22, paddingVertical: 20 }}>
          <T style={{ fontSize: 24, fontWeight: '500', textAlign: 'center' }}>{e.title}</T>
          <T style={{ color: C.muted, textAlign: 'center', marginTop: 6 }}>{message || e.body}</T>
          {mascot ? (
            <>
              <Dashed color={C.border} style={{ marginVertical: 16 }} />
              <T style={{ textAlign: 'center', color: C.accentInk }}>{e.say}</T>
            </>
          ) : null}
        </View>
        <TornEdge color={C.surface} />
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingBottom: 16, gap: 8 }}>
        <Button label={primary.label} onPress={primary.onPress} />
        {secondary ? <Button kind="secondary" label={secondary.label} onPress={secondary.onPress} /> : null}
      </View>
    </SafeAreaView>
  );
}
