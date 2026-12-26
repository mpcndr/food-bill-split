/**
 * ชวนเพื่อนเข้าบิล: ส่งลิงก์ เพื่อนเปิดบนเว็บ ใส่ชื่อแล้วเข้าได้เลย หรือบอกรหัส 6 ตัวให้ใส่ในแอป แล้วเจ้าของบิลกดอนุมัติ
 * คนที่ยังไม่อนุมัติไม่เห็นอะไรในบิลเลย
 */
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Check, Share2, X } from 'lucide-react-native';
import { Alert } from '../../../src/alert';
import { roomsApi, type Member } from '../../../src/api';
import { useBill, useStore } from '../../../src/store';
import { Avatar, Button, IconButton, SectionTitle, T } from '../../../src/components/ui';
import { C, R } from '../../../src/theme';

const POLL_MS = 4000;

export default function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill } = useBill(id);
  const store = useStore();
  const [code, setCode] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMembers(await roomsApi.members(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id]);

  const loadInvite = useCallback(
    () =>
      roomsApi
        .invite(id)
        .then((r) => (setCode(r.code), setLink(r.link ?? null)))
        .catch((e) => setError(e instanceof Error ? e.message : String(e))),
    [id],
  );

  useEffect(() => {
    void loadInvite();
    void load();
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load, loadInvite]);

  if (!bill) return null;

  const setRole = async (userId: string, role: 'editor' | null) => {
    try {
      const res = await roomsApi.setRole(id, userId, role);
      store.adoptBill(res.bill, res.permissions);
      // เอาคนออกแล้วลิงก์กับรหัสเดิมใช้ไม่ได้ เอาอันใหม่มา
      if (!role) await loadInvite();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const share = () =>
    code &&
    Share.share({
      message: [
        `มาหารบิล "${bill.title || bill.restaurant || 'บิลของเรา'}" กัน`,
        link ? `แตะแล้วใส่ชื่อได้เลย ไม่ต้องลงแอป\n${link}` : `เปิดแอปขอทาน กด "เข้าบิลเพื่อน" แล้วใส่รหัส ${code}`,
      ].join('\n'),
    }).catch(() => Alert.alert('ส่งไม่ได้', 'เครื่องนี้เปิดหน้าส่งต่อไม่ได้ ลองบอกรหัสให้เพื่อนแทน'));

  const pending = members?.filter((m) => m.role === 'pending') ?? [];
  const inRoom = members?.filter((m) => m.role !== 'pending') ?? [];
  const label = (m: Member) => m.name || 'ไม่ได้ตั้งชื่อ';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, gap: 16 }}>
      <T style={{ fontSize: 20, fontWeight: '700' }}>ชวนเพื่อนเข้าบิล</T>
      <Button label="ส่งลิงก์ให้เพื่อน" icon={<Share2 size={20} color={C.onStrong} />} disabled={!code} onPress={() => void share()} />
      <T style={{ color: C.muted, fontSize: 13, textAlign: 'center', marginTop: -6 }}>เพื่อนแตะลิงก์ ใส่ชื่อ แล้วเข้าบิลได้เลย ส่งให้เฉพาะคนที่มาหารนะ</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: R.lg, padding: 16 }}>
        <T style={{ flex: 1, color: C.muted, fontSize: 14 }}>เพื่อนที่มีแอปแล้ว ใส่รหัสนี้ แล้วรอคุณอนุมัติ</T>
        {code ? (
          <View accessible accessibilityLabel={`รหัส ${code.split('').join(' ')}`}>
            <T style={{ fontSize: 24, fontWeight: '700', letterSpacing: 4 }}>{code}</T>
          </View>
        ) : (
          <ActivityIndicator color={C.strong} />
        )}
      </View>
      {error ? <T style={{ color: C.danger }}>{error}</T> : null}

      {pending.length ? (
        <>
          <SectionTitle title="ขอเข้าบิล" right={`${pending.length} คน`} />
          {pending.map((m) => (
            <View key={m.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: R.md, padding: 10 }}>
              <Avatar name={label(m)} size={36} />
              <T style={{ flex: 1, fontWeight: '600' }}>{label(m)}</T>
              <IconButton label={`ไม่ให้ ${label(m)} เข้า`} onPress={() => void setRole(m.userId, null)} size={40} bg={C.soft}>
                <X size={18} color={C.ink} />
              </IconButton>
              <Pressable accessibilityRole="button" accessibilityLabel={`อนุมัติ ${label(m)}`} onPress={() => void setRole(m.userId, 'editor')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.strong, borderRadius: R.pill, paddingHorizontal: 14, minHeight: 40 }}>
                <Check size={16} color={C.onStrong} />
                <T style={{ color: C.onStrong, fontWeight: '600' }}>อนุมัติ</T>
              </Pressable>
            </View>
          ))}
        </>
      ) : null}

      <SectionTitle title="อยู่ในบิลแล้ว" right={members ? `${inRoom.length} คน` : undefined} />
      {inRoom.map((m) => (
        <View key={m.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
          <Avatar name={label(m)} size={32} />
          <T style={{ flex: 1 }}>
            {label(m)}
            {m.me ? ' (คุณ)' : ''}
          </T>
          {m.role === 'owner' ? (
            <T style={{ color: C.muted, fontSize: 12 }}>เจ้าของบิล</T>
          ) : (
            <IconButton label={`เอา ${label(m)} ออกจากบิล`} onPress={() => void setRole(m.userId, null)} size={36} bg="transparent">
              <X size={16} color={C.muted} />
            </IconButton>
          )}
        </View>
      ))}
    </ScrollView>
  );
}
