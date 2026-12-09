/**
 * ตั้งชื่อเล่น: เพื่อนกับเจ้าของบิลเห็นชื่อนี้ตอนเราขอเข้าบิล
 * ยังไม่มีบัญชีจริง (LINE Login มาตอนมีเซิร์ฟเวอร์ออนไลน์) ชื่อผูกกับเครื่องนี้
 */
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { roomsApi } from '../src/api';
import { useStore } from '../src/store';
import { Avatar, Button, T } from '../src/components/ui';
import { C, R } from '../src/theme';

export default function ProfileScreen() {
  const { then } = useLocalSearchParams<{ then?: string }>();
  const store = useStore();
  const [name, setName] = useState(store.myName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = name.replace(/\s+/g, ' ').trim();

  const save = async () => {
    if (!clean) return;
    setBusy(true);
    setError(null);
    try {
      await roomsApi.setName(clean);
      store.setMyName(clean);
      if (then) router.replace(then as Href);
      else router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, padding: 20, gap: 14 }}>
      <View style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
        <Avatar name={clean || '?'} size={64} />
        <T style={{ fontSize: 20, fontWeight: '700' }}>เพื่อนจะเห็นคุณชื่ออะไรดี</T>
        <T style={{ color: C.muted, textAlign: 'center' }}>ใช้ตอนชวนเพื่อนหรือขอเข้าบิลของเพื่อน</T>
      </View>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="ชื่อเล่น"
        placeholderTextColor={C.muted}
        maxLength={40}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={save}
        accessibilityLabel="ชื่อเล่น"
        style={{ backgroundColor: C.surface, borderRadius: R.md, padding: 14, fontSize: 18, color: C.ink }}
      />
      {error ? <T style={{ color: C.accentInk }}>{error}</T> : null}
      <Button label={busy ? 'กำลังบันทึก…' : 'บันทึก'} disabled={!clean || busy} onPress={save} />
    </View>
  );
}
