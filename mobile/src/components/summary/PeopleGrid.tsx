import { Pressable, View } from 'react-native';
import { CircleCheck, Share2 } from 'lucide-react-native';
import { useBillNav } from '../../bill/useBillNav';
import { useOpenBill } from '../../bill/useOpenBill';
import { C, fmt, R, shadow } from '../../theme';
import { Avatar, IconButton, T } from '../ui';
import { useSummary } from './SummaryContext';

type PersonAmount = ReturnType<typeof useSummary>['people'][number];

/** ยอดของแต่ละคน การ์ดละคน แตะเพื่อดูใบรับเงิน */
export function PeopleGrid() {
  const { people } = useSummary();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {people.map((p) => (
        <PersonCard key={p.id} person={p} />
      ))}
    </View>
  );
}

function PersonCard({ person }: { person: PersonAmount }) {
  const { bill, closed } = useOpenBill();
  const { payerId, send, canSend } = useSummary();
  const { go } = useBillNav();
  const paid = !!bill.paidAt?.[person.id];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`ใบรับเงินของ ${person.name}${paid ? ' ได้รับเงินแล้ว' : ''}`}
      onPress={() => go('receipt', { person: person.id })}
      style={({ pressed }) => [{ width: '48%', backgroundColor: C.surface, borderRadius: R.lg, padding: 12, gap: 4, opacity: pressed ? 0.7 : 1 }, shadow]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 }}>
        <View>
          <Avatar name={person.name} size={30} />
          {paid ? (
            <View style={{ position: 'absolute', right: -4, bottom: -4 }}>
              <CircleCheck size={16} color={C.surface} fill={C.ok} />
            </View>
          ) : null}
        </View>
        <T style={{ fontWeight: '600', flex: 1 }} numberOfLines={1}>
          {person.name}
        </T>
        {person.id !== payerId && !closed && canSend ? (
          <IconButton label={`ส่งยอดกับ QR ให้ ${person.name}`} onPress={() => send(person.id)} size={34} bg={C.soft}>
            <Share2 size={16} color={C.ink} />
          </IconButton>
        ) : null}
      </View>
      <T style={{ fontSize: 22, fontWeight: '600' }}>{fmt(person.amount)} ฿</T>
      <ClaimButton personId={person.id} />
      <RoundedUp person={person} />
    </Pressable>
  );
}

/** "นี่คือฉัน": the server checks it is really you and that you haven't picked someone else. */
function ClaimButton({ personId }: { personId: string }) {
  const { perms, update } = useOpenBill();
  if (!perms?.people[personId]?.claim) return null;
  const claim = () => update((b) => ({ ...b, people: b.people.map((p) => (p.id === personId ? { ...p, userId: perms.userId } : p)) }));
  return (
    <Pressable accessibilityRole="button" onPress={claim} style={{ marginTop: 4, minHeight: 34, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ fontSize: 12 }}>นี่คือฉัน</T>
    </Pressable>
  );
}

/**
 * เลิกให้ปัดเศษเป็นทิปแล้ว (เงินไปค้างที่คนออกเงิน ไม่ถึงนังหนู) บิลเก่าที่ปัดไว้ยังคิดยอดเดิม
 * เพราะส่งยอดให้เพื่อนไปแล้ว เจ้าตัวเอาออกเองได้
 */
function RoundedUp({ person }: { person: PersonAmount }) {
  const { perms, update } = useOpenBill();
  if (!(person.roundedUp > 0)) return null;
  const drop = () => update((b) => ({ ...b, tipBy: Object.fromEntries(Object.entries(b.tipBy ?? {}).filter(([k]) => k !== person.id)) }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 34 }}>
      <T style={{ flex: 1, fontSize: 12, color: C.muted }}>{`รวมปัดเศษ ${fmt(person.roundedUp)}`}</T>
      {perms?.people[person.id]?.tip ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`เอาปัดเศษของ ${person.name} ออก`} hitSlop={8} onPress={drop} style={{ minHeight: 34, justifyContent: 'center' }}>
          <T style={{ fontSize: 12, color: C.accentInk }}>เอาออก</T>
        </Pressable>
      ) : null}
    </View>
  );
}
