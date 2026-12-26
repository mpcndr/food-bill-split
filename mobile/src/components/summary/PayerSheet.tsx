import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import type { Person } from '@bill/shared';
import { useOpenBill } from '../../bill/useOpenBill';
import { C } from '../../theme';
import { Avatar, BottomSheet, CheckDot, T } from '../ui';
import { useSummary } from './SummaryContext';

/** แผ่นเลือกคนออกเงิน */
export function PayerSheet() {
  const { bill } = useOpenBill();
  const { picking, setPicking } = useSummary();
  return (
    <BottomSheet visible={picking} onClose={() => setPicking(false)} tapOutside handle style={{ paddingTop: 29 }}>
      <T style={{ fontSize: 20, fontWeight: '500' }}>ใครออกเงินไปก่อน</T>
      <T style={{ fontSize: 13, color: C.muted, marginBottom: 6 }}>เพื่อนจะโอนให้คนนี้ เลือกได้เฉพาะคนที่ตั้งช่องทางรับเงินแล้ว</T>
      <ScrollView style={{ maxHeight: 420 }}>
        {bill.people.map((p, i) => (
          <Option key={p.id} person={p} last={i === bill.people.length - 1} />
        ))}
      </ScrollView>
      <T style={{ fontSize: 12, color: C.muted, marginTop: 10 }}>คนที่เลือกไม่ได้ ชวนเขาเข้าแอปแล้วใส่ช่องทางรับเงินที่ ฉัน {'>'} ช่องทางรับเงิน</T>
    </BottomSheet>
  );
}

function Option({ person, last }: { person: Person; last: boolean }) {
  const { payerId, meId, channelOf, channelText, pickPayer, setPicking } = useSummary();
  const ok = !!channelOf(person.id).kind;
  const on = person.id === payerId;
  const me = person.id === meId;
  const addMine = () => {
    setPicking(false);
    router.push('/payout');
  };
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on, disabled: !ok }}
      accessibilityLabel={`${person.name} ${channelText(person.id)}`}
      disabled={!ok}
      onPress={() => pickPayer(person.id)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, opacity: ok ? 1 : 0.5, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.soft }}
    >
      <Avatar name={person.name} size={34} />
      <View style={{ flex: 1 }}>
        <T>{`${person.name}${me ? ' (ฉัน)' : ''}`}</T>
        <T style={{ fontSize: 12, color: C.muted }}>{channelText(person.id)}</T>
      </View>
      {ok ? (
        on ? <CheckDot /> : null
      ) : me ? (
        <Pressable accessibilityRole="button" onPress={addMine} hitSlop={8}>
          <T style={{ fontSize: 13, color: C.accentInk }}>ใส่เลย</T>
        </Pressable>
      ) : (
        <T style={{ fontSize: 12, color: C.muted }}>เลือกไม่ได้</T>
      )}
    </Pressable>
  );
}
