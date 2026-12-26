/**
 * เข้าบิลจากลิงก์ที่เพื่อนส่งมา: ใส่ชื่ออย่างเดียวแล้วเข้าได้เลย ไม่ต้องลงแอป ไม่ต้องเข้าระบบ ไม่ต้องรออนุมัติ
 * เจ้าของบิลใส่ชื่อเราไว้แล้ว แตะชื่อนั้นได้เลย (server/src/links.ts)
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { billsApi, roomsApi, type BillWithPerms, type LinkInfo } from '../api';
import { useStore } from '../store';
import { INPUT_FONT } from '../fonts';
import { C, R, shadow } from '../theme';
import { Button, T } from './ui';

export function JoinByLink({ linkKey }: { linkKey: string }) {
  const store = useStore();
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** ลิงก์ใช้ไม่ได้ หรือยังถามเซิร์ฟเวอร์ไม่ได้ */
  const [stuck, setStuck] = useState<string | null>(null);

  const enter = (billId: string, res: BillWithPerms, myName: string) => {
    store.setMyName(myName);
    store.adoptBill(res.bill, res.permissions);
    // มาจากลิงก์เพื่อหารบิลนี้ ไม่ต้องดูวิธีใช้หรือใส่ช่องทางรับเงินก่อน
    store.setTutorialSeen();
    store.setPayAsked();
    router.replace({ pathname: '/bill/[id]', params: { id: billId } });
  };

  const load = async () => {
    setStuck(null);
    try {
      const i = await roomsApi.link(linkKey);
      if (i.member) return enter(i.billId, await billsApi.get(i.billId), i.name || store.myName);
      setInfo(i);
      setName((n) => n || i.name || store.myName);
    } catch (e) {
      setStuck(e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => {
    if (store.ready) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.ready, linkKey]);

  const clean = name.replace(/\s+/g, ' ').trim();
  const join = async () => {
    if (!clean || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await roomsApi.joinLink(linkKey, clean);
      enter(res.billId, res, clean);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Image source={require('../../assets/mascot/main.png')} style={{ width: 132, height: 132, alignSelf: 'center' }} resizeMode="contain" accessibilityElementsHidden />
        {stuck ? (
          <>
            <T style={{ fontSize: 18, fontWeight: '500', textAlign: 'center' }}>{stuck}</T>
            <Button label="ลองใหม่" onPress={() => void load()} />
          </>
        ) : !info ? (
          <ActivityIndicator color={C.strong} />
        ) : (
          <>
            <View style={{ gap: 2 }}>
              <T style={{ textAlign: 'center', color: C.muted }}>เพื่อนชวนมาหาร</T>
              <T style={{ textAlign: 'center', fontSize: 24, fontWeight: '500' }} numberOfLines={2}>
                {info.title || 'บิลนี้'}
              </T>
            </View>
            {info.names.length ? (
              <View style={{ gap: 8 }}>
                <T style={{ color: C.muted, fontSize: 14 }}>เพื่อนใส่ชื่อไว้แล้ว คุณคือคนไหน</T>
                <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {info.names.map((n, i) => {
                    const on = n === clean;
                    return (
                      <Pressable key={`${n}${i}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setName(n)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: R.pill, backgroundColor: on ? C.strong : C.surface }}>
                        <T style={{ color: on ? C.onStrong : C.ink }}>{n}</T>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
            <View style={{ gap: 8 }}>
              <T style={{ color: C.muted, fontSize: 14 }}>{info.names.length ? 'ไม่มีชื่อคุณ พิมพ์ได้เลย' : 'คุณชื่ออะไร'}</T>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="ชื่อเล่น"
                placeholderTextColor={C.muted}
                maxLength={40}
                returnKeyType="go"
                onSubmitEditing={() => void join()}
                accessibilityLabel="ชื่อเล่น"
                style={[{ ...INPUT_FONT, backgroundColor: C.surface, borderRadius: R.md, padding: 14, fontSize: 18, color: C.ink }, shadow]}
              />
            </View>
            {error ? <T style={{ color: C.danger }}>{error}</T> : null}
            <Button label={busy ? 'กำลังเข้า…' : 'เข้าร่วม'} disabled={!clean || busy} onPress={() => void join()} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
