/**
 * เข้าบิลของเพื่อน: ใส่รหัส 6 ตัวที่เจ้าของบิลส่งมา แล้วรอเจ้าของอนุมัติ
 * ระหว่างรอไม่เห็นอะไรในบิลเลย พออนุมัติแล้วบิลจะเข้ามาอยู่ในแอปเรา
 */
import { useEffect, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_CODE } from '@bill/shared';
import { ApiError, billsApi, roomsApi } from '../src/api';
import { JoinByLink } from '../src/components/JoinByLink';
import { useStore } from '../src/store';
import { Button, Header, T } from '../src/components/ui';
import { Companion } from '../src/components/Companion';
import { C, R } from '../src/theme';
import { FONT, INPUT_FONT } from '../src/fonts';

const POLL_MS = 4000;

/** เปิดจากลิงก์ชวน (?k=...) ใส่แค่ชื่อ / ไม่มีลิงก์ ใส่รหัส 6 ตัวแล้วรอเจ้าของอนุมัติ */
export default function JoinScreen() {
  const { k } = useLocalSearchParams<{ k?: string }>();
  return k ? <JoinByLink linkKey={k} /> : <JoinByCode />;
}

function JoinByCode() {
  const store = useStore();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  // ask for a name first: the owner needs to know who is knocking
  useEffect(() => {
    if (store.ready && !store.myName) router.replace({ pathname: '/profile', params: { then: '/join' } });
  }, [store.ready, store.myName]);

  const open = (billId: string) => router.replace({ pathname: '/bill/[id]', params: { id: billId } });

  // wait for the owner: the bill comes back once we are approved
  useEffect(() => {
    if (!waiting) return;
    let t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await billsApi.get(waiting);
        if (!alive.current) return;
        store.adoptBill(res.bill, res.permissions);
        open(waiting);
      } catch (e) {
        if (!alive.current) return;
        if (e instanceof ApiError && (e.code === API_CODE.NOT_MEMBER || e.code === API_CODE.BILL_DELETED)) {
          // turned down by the owner, or the bill is gone
          setWaiting(null);
          return setError(e.message);
        }
        t = setTimeout(tick, POLL_MS);
      }
    };
    t = setTimeout(tick, POLL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await roomsApi.join(code);
      if (res.status === 'member') {
        store.adoptBill(res.bill, res.permissions);
        return open(res.billId);
      }
      setWaiting(res.billId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="เข้าบิลของเพื่อน" />
      <View style={{ padding: 20, gap: 14 }}>
        {waiting ? (
          <View style={{ backgroundColor: C.surface, borderRadius: R.lg, padding: 18, gap: 6 }}>
            <T style={{ fontSize: 18, fontWeight: '700' }}>ส่งคำขอแล้ว</T>
            <T style={{ color: C.muted }}>รอเจ้าของบิลกดอนุมัติ พออนุมัติแล้วบิลจะเปิดให้เอง ไม่ต้องกดอะไร</T>
          </View>
        ) : (
          <>
            <T style={{ color: C.muted }}>ใส่รหัส 6 ตัวที่เพื่อนส่งมา</T>
            <TextInput
              value={clean}
              onChangeText={setCode}
              placeholder="K7QX2M"
              placeholderTextColor={C.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
              accessibilityLabel="รหัสเข้าบิล"
              style={{ ...INPUT_FONT, fontFamily: FONT.monoMedium, backgroundColor: C.surface, borderRadius: R.md, padding: 16, fontSize: 28, textAlign: 'center', color: C.ink }}
            />
            {error ? <T style={{ color: C.danger }}>{error}</T> : null}
            <Button label={busy ? 'กำลังส่ง…' : 'ขอเข้าบิล'} disabled={clean.length !== 6 || busy} onPress={() => void send()} />
          </>
        )}
      </View>
      <Companion
        bottom={24}
        mood={waiting ? 'shy' : error ? 'worry' : 'idle'}
        say={waiting ? 'รอแป๊บน้า หนูไปเคาะประตูให้แล้ว~' : error ? null : 'ขอรหัสจากเจ้าของบิลมาใส่ได้เลย'}
      />
    </SafeAreaView>
  );
}
