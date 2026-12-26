/**
 * วิธีใช้ตอนเปิดแอปครั้งแรก: 5 หน้า ปัดหรือกด "ต่อไป" ข้ามได้ทุกเมื่อ
 * ดูอีกครั้งได้จากหน้าแรก ("วิธีใช้")
 */
import { useRef, useState } from 'react';
import { FEATURES } from '../src/features';
import { Image, Pressable, ScrollView, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { mascotSource } from '../src/components/Companion';
import { Button, T } from '../src/components/ui';
import { useStore } from '../src/store';
import { C } from '../src/theme';

const PAGES: { img: ImageSourcePropType; title: string; body: string }[] = [
  { img: mascotSource('hero'), title: 'สวัสดีค่ะ หนูชื่อนังหนู', body: 'หนูช่วยหารบิลให้ ทุกคนจ่ายแค่ส่วนของตัวเอง ไม่ต้องคิดเลขเอง' },
  { img: mascotSource('peek'), title: 'ถ่ายใบเสร็จ', body: FEATURES.foreignCurrency ? 'หนูอ่านรายการกับราคาให้ ตรงไหนไม่ชัดหนูทำสีชมพูไว้ให้แก้ บิลต่างประเทศก็ได้ หนูแปลงเป็นบาทให้' : 'หนูอ่านรายการกับราคาให้ ตรงไหนไม่ชัดหนูทำสีชมพูไว้ให้แก้ ใบเสร็จต่างประเทศก็อ่านได้นะ' },
  { img: mascotSource('cheer'), title: 'แตะว่าใครหารอะไร', body: 'ใส่ชื่อเพื่อน แล้วแตะรายการเพื่อเลือกคนหาร กี่คนก็หารให้' },
  { img: mascotSource('beg'), title: 'ส่งยอดพร้อม QR', body: 'ใส่พร้อมเพย์ของเราครั้งเดียว ทุกคนได้ยอดของตัวเองพร้อม QR สแกนจ่ายได้เลย' },
  { img: mascotSource('idle'), title: 'หนูอยู่มุมจอทุกหน้า', body: 'แตะหนูเพื่อคุย กดค้างไว้ถ้าอยากให้หนูเงียบหรือซ่อน' },
];

export default function Tutorial() {
  const store = useStore();
  const { width } = useWindowDimensions();
  // only what we call on it (RN 0.88's ScrollView ref type is not a plain class)
  const scroller = useRef<{ scrollTo: (o: { x: number; animated?: boolean }) => void } | null>(null);
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  const done = () => {
    store.setTutorialSeen();
    if (router.canGoBack()) router.back();
    else router.replace('/');
    // ครั้งแรก: ถามช่องทางรับเงินต่อ (V8 แบบ 1) ข้ามได้
    if (!store.payAsked) setTimeout(() => router.push({ pathname: '/payout', params: { first: '1' } }), 350);
  };
  const go = (i: number) => {
    scroller.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, minHeight: 48 }}>
        {!last ? (
          <Pressable accessibilityRole="button" onPress={done} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
            <T style={{ color: C.muted, fontSize: 15 }}>ข้าม</T>
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        ref={(r) => {
          scroller.current = r as unknown as typeof scroller.current;
        }}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {PAGES.map((p, i) => (
          <View key={p.title} style={{ width, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center', gap: 16 }} accessibilityLabel={`หน้า ${i + 1} จาก ${PAGES.length}`}>
            <Image source={p.img} resizeMode="contain" style={{ width: width * 0.7, height: width * 0.6 }} accessibilityIgnoresInvertColors />
            <T style={{ fontSize: 26, fontWeight: '700', textAlign: 'center' }}>{p.title}</T>
            <T style={{ fontSize: 16, color: C.muted, textAlign: 'center', lineHeight: 24 }}>{p.body}</T>
          </View>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 16 }}>
        {PAGES.map((p, i) => (
          <View key={p.title} style={{ width: i === page ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === page ? C.strong : C.dim }} />
        ))}
      </View>
      <View style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
        <Button label={last ? 'เริ่มเลย' : 'ต่อไป'} onPress={() => (last ? done() : go(page + 1))} />
      </View>
    </SafeAreaView>
  );
}
