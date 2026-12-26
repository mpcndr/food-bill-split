/**
 * ช่องทางรับเงิน (แท็บฉัน): เลือกได้ว่าจะให้เพื่อนจ่ายเข้าพร้อมเพย์ หรือ QR จากแอปธนาคาร ใส่ไว้ทั้งสองอย่างแล้วสลับได้
 * QR ไทยและพร้อมเพย์ใส่ยอดของแต่ละคนให้เอง
 * ?first=1: ถามตอนเริ่มใช้แอป (หลังวิธีใช้ครั้งแรก, V8 แบบ 1) มีปุ่ม "เริ่มใช้งาน" กับ "ข้ามไปก่อน"
 * คนที่ยังไม่มีช่องทางรับเงินเป็นคนออกเงินในบิลไม่ได้ ถ้าข้าม หน้าแรกมีการ์ดเตือน
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '../src/alert';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { Check, ImagePlus, QrCode, Smartphone } from 'lucide-react-native';
import { formatPromptPayId, isThaiQr, normalizePromptPayId, promptPayPayload } from '@bill/shared';
import { usePayChannel, useStore, type PayVia } from '../src/store';
import { pickBankQr } from '../src/payQr';
import { Button, Header, IconTile, T } from '../src/components/ui';
import { mascotSource } from '../src/components/Companion';
import { FONT, INPUT_FONT } from '../src/fonts';
import { C, R, shadow, TINTS } from '../src/theme';

function Choice({ on, label, sub, icon, tint, onPress }: { on: boolean; label: string; sub: string; icon: ReactNode; tint: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${label} ${sub}`}
      onPress={onPress}
      style={[{ flex: 1, backgroundColor: C.surface, borderRadius: R.lg, borderWidth: 2, borderColor: on ? C.strong : 'transparent', padding: 12, gap: 8 }, shadow]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <IconTile size={36} tint={tint}>
          {icon}
        </IconTile>
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 0 : 2, borderColor: C.dim, backgroundColor: on ? C.strong : C.surface, alignItems: 'center', justifyContent: 'center' }}>
          {on ? <Check size={14} color={C.onStrong} strokeWidth={3} /> : null}
        </View>
      </View>
      <View>
        <T style={{ fontWeight: '500' }}>{label}</T>
        <T style={{ color: C.muted, fontSize: 12 }} numberOfLines={1}>
          {sub}
        </T>
      </View>
    </Pressable>
  );
}

export default function Payout() {
  const store = useStore();
  const first = useLocalSearchParams<{ first?: string }>().first === '1';
  useEffect(() => {
    if (first) store.setPayAsked();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, [first]);
  const [draft, setDraft] = useState(store.payout);
  const pp = normalizePromptPayId(draft);
  const qr = store.payQr;
  const qrData = store.payQrData;
  const pay = usePayChannel();
  const [via, setVia] = useState<PayVia>(store.payVia ?? pay.kind ?? 'promptpay');
  const pickVia = (v: PayVia) => {
    setVia(v);
    store.setPayVia(v);
  };
  /** เลือกไว้แล้วแต่ยังไม่ได้ใส่ ตอนนี้ยังใช้อีกช่องอยู่ */
  const waiting = pay.kind !== null && pay.kind !== via;

  const save = (t: string) => {
    const clean = t.replace(/[^\d-]/g, '');
    setDraft(clean);
    store.setPayout(clean);
  };
  const removeQr = () =>
    Alert.alert('ลบรูป QR นี้?', 'ลบแค่ในแอป รูปในเครื่องยังอยู่', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'ลบรูป', style: 'destructive', onPress: () => store.setPayQr(null) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      {first ? null : <Header title="ช่องทางรับเงิน" />}
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: first ? 28 : 12, paddingBottom: first ? 180 : 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        {first ? (
          <View style={{ gap: 8 }}>
            <T style={{ fontSize: 26, fontWeight: '500', lineHeight: 36 }}>เพื่อนจะโอนให้คุณทางไหนดี</T>
            <T style={{ color: C.muted, fontSize: 14 }}>ใส่ไว้ครั้งเดียว เวลาคุณออกเงินไปก่อน แอปแนบ QR ให้เพื่อนสแกนจ่ายเลย</T>
            {store.companion !== 'hidden' ? <Image source={mascotSource('beg')} resizeMode="contain" accessible={false} style={{ width: 140, height: 112, alignSelf: 'center' }} /> : null}
          </View>
        ) : null}
        <View accessibilityRole="radiogroup" accessibilityLabel="รับเงินทางไหน" style={{ gap: 10 }}>
          <T style={{ fontSize: 16, fontWeight: '500' }}>รับเงินทางไหน</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Choice on={via === 'promptpay'} label="พร้อมเพย์" sub={pp ? formatPromptPayId(pp) : 'ใส่เบอร์'} icon={<Smartphone size={20} color={C.ink} />} tint={TINTS[2]} onPress={() => pickVia('promptpay')} />
            <Choice on={via === 'qr'} label="QR ธนาคาร" sub={qr ? 'แนบรูปแล้ว' : 'แนบรูป'} icon={<QrCode size={20} color={C.ink} />} tint={TINTS[4]} onPress={() => pickVia('qr')} />
          </View>
        </View>

        {/* พร้อมเพย์ */}
        {via === 'promptpay' ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: 14, gap: 10 }, shadow]}>
            <TextInput
              value={draft}
              onChangeText={save}
              keyboardType="number-pad"
              placeholder="เบอร์มือถือ หรือเลขบัตรประชาชน"
              placeholderTextColor={C.muted}
              accessibilityLabel="พร้อมเพย์สำหรับรับเงิน"
              style={{ ...INPUT_FONT, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, minHeight: 48, fontSize: 17, color: C.ink }}
            />
            {draft && !pp ? <T style={{ color: C.danger, fontSize: 12 }}>ใส่เบอร์ 10 หลัก หรือเลขบัตร 13 หลัก</T> : null}
            {pp && promptPayPayload(pp) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ backgroundColor: C.surface, borderRadius: 10, padding: 4, borderWidth: 1, borderColor: C.line }}>
                  <QRCode value={promptPayPayload(pp) ?? ''} size={64} color={C.ink} backgroundColor={C.surface} />
                </View>
                <T style={{ flex: 1, color: C.muted, fontSize: 13 }}>{`QR พร้อมเพย์ ${formatPromptPayId(pp)} ใส่ยอดของแต่ละคนให้เอง`}</T>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* รูป QR จากแอปธนาคาร */}
        {via === 'qr' ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: 14, gap: 10 }, shadow]}>
            {qr ? (
              <>
                <View style={{ alignItems: 'center', gap: 8 }}>
                  {qrData ? (
                    <View style={{ backgroundColor: C.surface, borderRadius: 12, padding: 6, borderWidth: 1, borderColor: C.line }}>
                      <QRCode value={qrData} size={160} color={C.ink} backgroundColor={C.surface} />
                    </View>
                  ) : (
                    <Image source={{ uri: qr }} resizeMode="contain" style={{ width: 200, height: 200, borderRadius: 12, backgroundColor: C.soft }} />
                  )}
                  <T style={{ color: C.muted, fontSize: 13, textAlign: 'center' }}>
                    {!qrData ? 'อ่าน QR ในรูปไม่ได้ จะส่งไปทั้งรูป' : isThaiQr(qrData) ? 'QR ธนาคาร ใส่ยอดของแต่ละคนให้เอง' : 'QR ธนาคาร เพื่อนสแกนแล้วใส่ยอดเอง'}
                  </T>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable accessibilityRole="button" onPress={() => void pickBankQr(store.setPayQr)} style={{ flex: 1, minHeight: 48, borderRadius: R.md, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ color: C.accentInk, fontWeight: '500' }}>เปลี่ยนรูป</T>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={removeQr} style={{ flex: 1, minHeight: 48, borderRadius: R.md, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ color: C.muted }}>ลบรูป</T>
                  </Pressable>
                </View>
              </>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => void pickBankQr(store.setPayQr)}
                style={{ minHeight: 56, borderRadius: R.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.dim, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <ImagePlus size={18} color={C.accentInk} />
                <T style={{ color: C.accentInk, fontWeight: '500' }}>แนบรูป QR จากแอปธนาคาร</T>
              </Pressable>
            )}
            <T style={{ color: C.muted, fontSize: 12 }}>เซฟ QR รับเงินจากแอปธนาคารเป็นรูปไว้ก่อน แล้วเลือกรูปนั้น</T>
          </View>
        ) : null}

        {waiting ? (
          <T style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>
            {via === 'qr' ? 'ยังไม่ได้แนบรูป ระหว่างนี้ใช้พร้อมเพย์ไปก่อน' : 'ยังไม่ได้ใส่เบอร์ ระหว่างนี้ใช้ QR ธนาคารไปก่อน'}
          </T>
        ) : null}
      </ScrollView>
      {first ? (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, gap: 6 }}>
          <Button label="เริ่มใช้งาน" disabled={!pay.kind} onPress={() => router.back()} />
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <T style={{ color: C.muted }}>ข้ามไปก่อน</T>
          </Pressable>
          <T style={{ color: C.muted, fontSize: 11, textAlign: 'center' }}>ข้ามได้ แต่จะยังเป็นคนออกเงินในบิลไม่ได้ ใส่ทีหลังได้ที่ ฉัน {'>'} ช่องทางรับเงิน</T>
        </View>
      ) : null}
    </SafeAreaView>
  );
}
