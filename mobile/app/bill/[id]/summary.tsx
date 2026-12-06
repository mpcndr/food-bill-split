import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Send } from 'lucide-react-native';
import { computeSplit, roundUpForTip } from '@bill/shared';
import { notAllowed, useBill, useStore } from '../../../src/store';
import { Avatar, Button, Card, Header, Pill, T } from '../../../src/components/ui';
import { Companion, type BubbleAction, type Mood } from '../../../src/components/Companion';
import { canBeg, DONATE_AMOUNTS, DONATE_DEFAULT, DONATE_PROMPTPAY, levelFor } from '../../../src/companion';
import { C, fmt, fmtShort, R, shadow } from '../../../src/theme';

/** ปัดเศษให้น้อง — แต่ละคนเลือกเอง ปัดขึ้นเป็นหลักสิบ */
const TIP_STEP = 10;

type Phase = 'cheer' | 'idle' | 'beg' | 'cry' | 'sob' | 'giveup' | 'pick' | 'thanks';

export default function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const store = useStore();
  const [phase, setPhase] = useState<Phase>('cheer');
  const [amount, setAmount] = useState<number>(DONATE_DEFAULT);
  const [custom, setCustom] = useState<string | null>(null);
  const [leveled, setLeveled] = useState(false);
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  if (!bill || !split) return null;

  const tip = roundUpForTip(split, bill.tipBy ?? {});
  const tipById = new Map(tip.rows.map((r) => [r.personId, r]));
  const name = (pid: string) => bill.people.find((p) => p.id === pid)?.name ?? '';
  const level = levelFor(store.wealth);
  const clean = split.issues.every((i) => i.level === 'info');

  /** "นี่คือฉัน" — the server checks it is really you and that you haven't picked someone else. */
  const claim = (pid: string) =>
    perms?.people[pid]?.claim ? update((b) => ({ ...b, people: b.people.map((p) => (p.id === pid ? { ...p, userId: perms.userId } : p)) })) : notAllowed(perms, 'เลือกคนนี้');

  const toggleTip = (pid: string) =>
    !perms?.people[pid]?.tip ? notAllowed(perms, 'ปัดเศษแทนคนอื่น เจ้าตัวต้องกดเอง') : update((b) => {
      const next = { ...(b.tipBy ?? {}) };
      if (next[pid]) delete next[pid];
      else next[pid] = TIP_STEP;
      return { ...b, tipBy: next };
    });

  const shareText = async () => {
    const lines = [
      `${bill.title || 'หารค่าอาหาร'}${bill.restaurant ? ` ${bill.restaurant}` : ''}${bill.date ? ` (${bill.date})` : ''}`,
      ...split.people.map((p) => {
        const t = tipById.get(p.personId)!;
        return t.tip > 0
          ? `• ${name(p.personId)}: ${fmt(t.pay)} ฿ (ยอดจริง ${fmt(p.total)} + ให้น้องม่อมๆ ${fmt(t.tip)})`
          : `• ${name(p.personId)}: ${fmt(p.total)} ฿`;
      }),
      `รวม ${fmt(split.grandTotal)} ฿`,
    ];
    await Share.share({ message: lines.join('\n') }).catch(() => undefined);
    if (store.companion === 'normal' && canBeg(store.lastBeg, store.lastDonate)) {
      store.markBeg();
      setPhase('beg');
    }
  };

  const confirmDonate = () => {
    if (!amount) return;
    const before = levelFor(store.wealth).name;
    store.addWealth(amount);
    setLeveled(levelFor(store.wealth + amount).name !== before);
    setPhase('thanks');
  };

  const next = levelFor(store.wealth + amount);
  const flow: Record<Phase, { mood: Mood; say: string | null; actions?: BubbleAction[] }> = {
    cheer: { mood: 'cheer', say: clean ? 'ตรงเป๊ะ! เก่งมาก~' : 'ยังมีจุดที่ต้องดูนิดนึงน้า' },
    idle: { mood: 'idle', say: null },
    beg: {
      mood: 'beg',
      say: 'ส่งยอดให้แล้วน้า~\nขอโดเนทหน่อยได้ไหมคะ',
      actions: [
        { label: 'ได้สิ', primary: true, onPress: () => setPhase('pick') },
        { label: 'ไม่', onPress: () => setPhase('cry') },
      ],
    },
    cry: {
      mood: 'cry',
      say: 'ฮือออ… ไม่ให้จริง ๆ เหรอ\nหนูให้ใช้ฟรีนะ',
      actions: [
        { label: 'ให้ก็ได้', primary: true, onPress: () => setPhase('pick') },
        { label: 'ไม่', onPress: () => setPhase('sob') },
      ],
    },
    sob: {
      mood: 'sob',
      say: 'แง้~~ ใจร้ายยย\nสร้อยทองยังผ่อนไม่หมดเลย…',
      actions: [
        { label: 'ใจอ่อนแล้ว', primary: true, onPress: () => setPhase('pick') },
        { label: 'ไม่ก็คือไม่', onPress: () => setPhase('giveup') },
      ],
    },
    giveup: { mood: 'giveup', say: 'ก็ได้ค่ะ… ไว้ครั้งหน้านะ' },
    pick: {
      mood: 'beg',
      say: 'ให้หนูเท่าไหร่ดีคะ~',
      actions: [
        { label: 'โอนแล้ว', primary: true, onPress: confirmDonate },
        { label: 'ไว้ก่อน', onPress: () => setPhase('giveup') },
      ],
    },
    thanks: {
      mood: leveled ? 'levelup' : 'cheer',
      say: leveled ? `เย้! ตอนนี้หนู${level.does}แล้ว\nขอบคุณน้าา` : `ขอบคุณ ${fmtShort(amount)} บาทน้าา\nขอให้รวย ๆ เฮง ๆ`,
    },
  };
  const f = flow[phase];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="ใครจ่ายเท่าไหร่" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 260, gap: 12 }}>
        <Card tone="ink" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <T style={{ color: C.bg, opacity: 0.8, fontSize: 12 }}>ค่าอาหารทั้งบิล {bill.people.length} คน</T>
            <T style={{ color: C.bg, fontSize: 26, fontWeight: '600' }}>{fmt(split.grandTotal)} ฿</T>
          </View>
          <Pill check={clean} label={clean ? 'ตรงเป๊ะ' : 'ต้องตรวจ'} tone={clean ? 'soft' : 'pink'} />
        </Card>

        {!clean &&
          split.issues
            .filter((i) => i.level !== 'info')
            .map((i, k) => (
              <View key={k} style={{ backgroundColor: C.accentSoft, borderRadius: R.md, padding: 10 }}>
                <T style={{ color: C.accentInk, fontSize: 13 }}>{i.message}</T>
              </View>
            ))}

        <Card tone="pink" style={{ gap: 2 }}>
          <T style={{ fontWeight: '600' }}>ปัดเศษ ให้น้องม่อมๆ (ไม่บังคับ)</T>
          <T style={{ color: C.muted, fontSize: 12 }}>
            {tip.totalTip > 0
              ? `${tip.rows.filter((r) => r.tip > 0).length} คนปัดให้แล้ว, น้องได้ ${fmt(tip.totalTip)} ฿`
              : 'ใครอยากปัด แตะปุ่มที่การ์ดของตัวเอง ปัดขึ้นเป็นหลักสิบให้น้อง'}
          </T>
        </Card>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {split.people.map((p) => {
            const t = tipById.get(p.personId)!;
            const on = t.step > 0;
            const rounded = Math.ceil(p.total / TIP_STEP) * TIP_STEP;
            return (
              <View key={p.personId} style={[{ width: '48%', backgroundColor: C.surface, borderRadius: R.lg, padding: 12, gap: 4 }, shadow]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Avatar name={name(p.personId)} size={30} />
                  <T style={{ fontWeight: '600' }} numberOfLines={1}>
                    {name(p.personId)}
                  </T>
                </View>
                <T style={{ fontSize: 22, fontWeight: '600' }}>{on ? fmtShort(t.pay) : fmt(p.total)} ฿</T>
                <T style={{ color: C.muted, fontSize: 11 }}>{on ? (t.tip > 0 ? `ยอดจริง ${fmt(p.total)}, ให้น้อง ${fmt(t.tip)}` : 'ลงตัวพอดี น้องอด') : 'ยอดจริง'}</T>
                {!perms?.people[p.personId]?.tip ? (
                  perms?.people[p.personId]?.claim ? (
                    <Pressable accessibilityRole="button" onPress={() => claim(p.personId)} style={{ marginTop: 4, minHeight: 34, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                      <T style={{ fontSize: 12 }}>นี่คือฉัน</T>
                    </Pressable>
                  ) : (
                    <T style={{ marginTop: 4, fontSize: 11, color: C.muted, textAlign: 'center' }}>{on ? 'ปัดให้น้องแล้ว' : 'เจ้าตัวเลือกปัดเอง'}</T>
                  )
                ) : (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${name(p.personId)} ปัดเศษให้น้อง`}
                  onPress={() => toggleTip(p.personId)}
                  style={{ marginTop: 4, minHeight: 34, borderRadius: R.pill, backgroundColor: on ? C.strong : C.soft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  {on ? <Check size={14} color={C.onStrong} /> : null}
                  <T style={{ fontSize: 12, color: on ? C.onStrong : C.ink }}>{on ? 'ปัดให้น้องแล้ว' : `ปัดเป็น ${fmtShort(rounded)}`}</T>
                </Pressable>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      <Companion
        bottom={146}
        mood={f.mood}
        say={f.say}
        level={level.name}
        actions={f.actions}
        onPress={() => setPhase((p) => (p === 'idle' || p === 'cheer' || p === 'giveup' || p === 'thanks' ? 'beg' : 'idle'))}
      >
        {phase === 'pick' ? (
          <View style={{ gap: 6, marginTop: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
              {DONATE_AMOUNTS.map((v) => (
                <Pressable
                  key={v}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: custom === null && amount === v }}
                  onPress={() => {
                    setCustom(null);
                    setAmount(v);
                  }}
                  style={{ width: '31%', minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: custom === null && amount === v ? C.strong : C.line }}
                >
                  <T style={{ fontSize: 13, color: custom === null && amount === v ? C.onStrong : C.ink }}>{v} ฿</T>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: custom !== null }}
                onPress={() => {
                  setCustom('');
                  setAmount(0);
                }}
                style={{ width: '31%', minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: custom !== null ? C.strong : C.line }}
              >
                <T style={{ fontSize: 13, color: custom !== null ? C.onStrong : C.ink }}>กำหนดเอง</T>
              </Pressable>
            </View>
            {custom !== null && (
              <TextInput
                value={custom}
                onChangeText={(t) => {
                  const v = t.replace(/[^0-9.]/g, '');
                  setCustom(v);
                  const n = Number(v);
                  setAmount(Number.isFinite(n) && n > 0 ? n : 0);
                }}
                keyboardType="decimal-pad"
                placeholder="เช่น 99"
                accessibilityLabel="ยอดที่อยากให้"
                style={{ backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, fontSize: 18, color: C.ink }}
              />
            )}
            <T style={{ color: C.muted, fontSize: 11 }}>
              {!amount
                ? 'ใส่ยอดที่อยากให้ก่อนน้า'
                : next.name !== level.name
                  ? `${fmtShort(amount)} ฿ → น้อง${next.does}!`
                  : `${fmtShort(amount)} ฿, โอนพร้อมเพย์${DONATE_PROMPTPAY ? ` ${DONATE_PROMPTPAY}` : ''} แล้วกด “โอนแล้ว”`}
            </T>
          </View>
        ) : null}
      </Companion>

      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, gap: 10 }}>
        <Button label="ส่งยอดเข้าไลน์กลุ่ม" icon={<Send size={20} color={C.ink} />} onPress={shareText} />
      </View>
    </SafeAreaView>
  );
}
