import type { ReactNode } from 'react';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { Bell, Check, Wallet } from 'lucide-react-native';
import type { OwedRow } from '../../collect';
import { C, fmt, R, shadow } from '../../theme';
import { Avatar, SectionTitle, T } from '../ui';
import { useCollect } from './CollectContext';

/** ใครยังไม่โอน: ทุกบิลรวมกัน ให้นังหนูทวง หรือกดว่าได้รับแล้ว */
export function OwedList() {
  const { owed, owedNames, justPaid } = useCollect();
  if (!owed.rows.length && !justPaid) return null;
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle icon={<Wallet size={16} color={C.accentInk} />} title="ใครยังไม่โอน" right={`${owedNames.length} คน`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4, paddingRight: 8 }}>
        {justPaid ? <JustPaidCard row={justPaid} /> : null}
        {owed.rows.map((r) => (
          <OwedCard key={`${r.billId}-${r.personId}`} row={r} />
        ))}
      </ScrollView>
    </View>
  );
}

function OwedCard({ row }: { row: OwedRow }) {
  const { nag, markPaid } = useCollect();
  return (
    <View style={[box, { backgroundColor: C.surface }, shadow]}>
      <Who name={row.name} />
      <T style={{ fontSize: 20, fontWeight: '600' }}>{fmt(row.amount)} ฿</T>
      <T style={{ color: C.muted, fontSize: 12 }} numberOfLines={1}>
        {row.billTitle}, {row.days ? `${row.days} วันแล้ว` : 'วันนี้'}
      </T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <SmallButton label={`ให้นังหนูทวง ${row.name}`} text="ทวง" icon={<Bell size={14} color={C.ink} />} bg={C.soft} onPress={() => void nag(row)} style={{ flex: 1 }} />
        <SmallButton label={`ได้รับเงินจาก ${row.name} แล้ว`} text="ได้แล้ว" icon={<Check size={14} color={C.accentInk} />} bg={C.accentSoft} color={C.accentInk} onPress={() => markPaid(row)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** เพิ่งกดว่าได้รับแล้ว ค้างไว้ครู่หนึ่งเผื่อกดผิด */
function JustPaidCard({ row }: { row: OwedRow }) {
  const { undoPaid } = useCollect();
  return (
    <View style={[box, { backgroundColor: C.accentSoft }]}>
      <Who name={row.name} />
      <T style={{ fontSize: 20, fontWeight: '600', color: C.muted, textDecorationLine: 'line-through' }}>{fmt(row.amount)} ฿</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Check size={14} color={C.ok} />
        <T style={{ color: C.ok, fontSize: 12, fontWeight: '600' }}>ได้รับแล้ว</T>
      </View>
      <SmallButton label={`ยกเลิก ยังไม่ได้รับจาก ${row.name}`} text="ยกเลิก" bg={C.surface} onPress={() => undoPaid(row)} />
    </View>
  );
}

function Who({ name }: { name: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Avatar name={name} size={30} />
      <T style={{ fontWeight: '600', flex: 1 }} numberOfLines={1}>
        {name}
      </T>
    </View>
  );
}

function SmallButton({ label, text, icon, bg, color = C.ink, onPress, style }: { label: string; text: string; icon?: ReactNode; bg: string; color?: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[{ minHeight: 36, borderRadius: R.pill, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }, style]}>
      {icon}
      <T style={{ fontSize: 13, color }}>{text}</T>
    </Pressable>
  );
}

const box: ViewStyle = { width: 168, borderRadius: R.lg, padding: 12, gap: 6 };
