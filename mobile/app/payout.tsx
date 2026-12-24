/**
 * ช่องทางรับเงิน (แท็บฉัน): พร้อมเพย์ หรือรูป QR จากแอปธนาคาร ใช้ทั้งสองอย่างหรืออย่างเดียวก็ได้
 * ตอนส่งยอดให้เพื่อน: มีรูป QR ธนาคาร = ใช้ QR นั้น (QR ไทยใส่ยอดให้แต่ละคนได้), ไม่มี = สร้าง QR พร้อมเพย์จากเบอร์
 */
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { ImagePlus, QrCode, Smartphone } from 'lucide-react-native';
import { formatPromptPayId, isThaiQr, normalizePromptPayId, promptPayPayload } from '@bill/shared';
import { useStore } from '../src/store';
import { pickBankQr } from '../src/payQr';
import { Header, IconTile, T } from '../src/components/ui';
import { FONT, INPUT_FONT } from '../src/fonts';
import { C, R, shadow, TINTS } from '../src/theme';

export default function Payout() {
  const store = useStore();
  const [draft, setDraft] = useState(store.payout);
  const pp = normalizePromptPayId(draft);
  const qr = store.payQr;
  const qrData = store.payQrData;
  const using = qr ? 'qr' : normalizePromptPayId(store.payout) ? 'promptpay' : null;

  const save = (t: string) => {
    const clean = t.replace(/[^\d-]/g, '');
    setDraft(clean);
    store.setPayout(clean);
  };
  const removeQr = () =>
    Alert.alert('เลิกใช้รูป QR นี้?', 'กลับไปใช้ QR พร้อมเพย์จากเบอร์แทน', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'เลิกใช้', style: 'destructive', onPress: () => store.setPayQr(null) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="ช่องทางรับเงิน" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 64, gap: 14 }} keyboardShouldPersistTaps="handled">
        <T style={{ color: C.muted, fontSize: 13 }}>ใส่ไว้ครั้งเดียว ตอนส่งยอดให้เพื่อน แอปแนบ QR ให้สแกนจ่ายเลย</T>

        {/* พร้อมเพย์ */}
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: 14, gap: 10 }, shadow]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconTile size={36} tint={TINTS[2]}>
              <Smartphone size={18} color={C.ink} />
            </IconTile>
            <T style={{ flex: 1, fontSize: 16, fontWeight: '500' }}>พร้อมเพย์</T>
            {using === 'promptpay' ? <T style={{ color: C.ok, fontSize: 12 }}>กำลังใช้</T> : null}
          </View>
          <TextInput
            value={draft}
            onChangeText={save}
            keyboardType="number-pad"
            placeholder="เบอร์มือถือ หรือเลขบัตรประชาชน"
            placeholderTextColor={C.muted}
            accessibilityLabel="พร้อมเพย์สำหรับรับเงิน"
            style={{ ...INPUT_FONT, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, minHeight: 48, fontSize: 17, color: C.ink }}
          />
          {draft && !pp ? <T style={{ color: C.accentInk, fontSize: 12 }}>ใส่เบอร์ 10 หลัก หรือเลขบัตร 13 หลัก</T> : null}
          {pp && promptPayPayload(pp) ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ backgroundColor: C.surface, borderRadius: 10, padding: 4, borderWidth: 1, borderColor: C.line }}>
                <QRCode value={promptPayPayload(pp) ?? ''} size={64} color={C.ink} backgroundColor={C.surface} />
              </View>
              <T style={{ flex: 1, color: C.muted, fontSize: 13 }}>{`QR พร้อมเพย์ ${formatPromptPayId(pp)} ใส่ยอดของแต่ละคนให้เอง`}</T>
            </View>
          ) : null}
        </View>

        {/* รูป QR จากแอปธนาคาร */}
        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: 14, gap: 10 }, shadow]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconTile size={36} tint={TINTS[4]}>
              <QrCode size={18} color={C.ink} />
            </IconTile>
            <T style={{ flex: 1, fontSize: 16, fontWeight: '500' }}>รูป QR จากแอปธนาคาร</T>
            {using === 'qr' ? <T style={{ color: C.ok, fontSize: 12 }}>กำลังใช้</T> : null}
          </View>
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
                  <T style={{ color: C.muted }}>เลิกใช้</T>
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
          <T style={{ color: C.muted, fontSize: 12 }}>เซฟ QR รับเงินจากแอปธนาคารเป็นรูปไว้ก่อน แล้วเลือกรูปนั้น มีรูปนี้แล้วจะใช้แทน QR พร้อมเพย์</T>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
