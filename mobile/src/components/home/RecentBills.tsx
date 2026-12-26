import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Receipt } from 'lucide-react-native';
import { currencyInfo, isForeign, type Bill, type BillProgress, type BillStage } from '@bill/shared';
import { splitOf } from '../../bill/useOpenBill';
import { progressOf } from '../../collect';
import { sortedBills, useStore } from '../../store';
import { C, fmt, R, shadow, TAG, TINTS } from '../../theme';
import { IconTile, SectionTitle, T } from '../ui';

const STAGE_TAG: Record<BillStage, { bg: string; fg: string }> = {
  items: { bg: C.soft, fg: C.muted },
  split: { bg: C.soft, fg: C.muted },
  send: { bg: C.accentSoft, fg: C.accentInk },
  collect: { bg: TAG.collectBg, fg: TAG.collectInk },
  done: { bg: TAG.doneBg, fg: TAG.doneInk },
};

function stageText(p: BillProgress, closed: boolean): string {
  switch (p.stage) {
    case 'items':
      return 'ยังไม่มีรายการ';
    case 'split':
      return 'หารอยู่';
    case 'send':
      return 'ยังไม่ส่งยอด';
    case 'collect':
      return p.debtors ? `รอเก็บ ${p.paid}/${p.debtors}` : 'ส่งแล้ว';
    case 'done':
      return closed ? 'ปิดจ็อบ' : 'รอปิดจ็อบ';
  }
}

export function RecentBills() {
  const bills = sortedBills(useStore().bills);
  if (!bills.length) return null;
  return (
    <>
      <SectionTitle icon={<Receipt size={16} color={C.accentInk} />} title="บิลล่าสุด" right={`${bills.length} บิล`} />
      {bills.map((b, i) => (
        <BillRow key={b.id} bill={b} tint={TINTS[i % TINTS.length]} />
      ))}
    </>
  );
}

/** บิลหนึ่งแถว: ป้ายบอกว่าถึงขั้นไหน กดค้างเพื่อลบ (ถ้าลบได้) */
function BillRow({ bill, tint }: { bill: Bill; tint: string }) {
  const { perms, myName } = useStore();
  const mine = perms[bill.id];
  const progress = progressOf(bill, mine, myName);
  const closed = !!bill.closedAt;
  const tag = STAGE_TAG[progress.stage === 'done' && !closed ? 'collect' : progress.stage];
  const canDelete = !!mine?.bill.delete;
  const askDelete = () => router.push({ pathname: '/bill/[id]/delete', params: { id: bill.id } });
  const total = fmt(splitOf(bill).billTotal);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/bill/[id]', params: { id: bill.id } })}
      onLongPress={() => (canDelete ? askDelete() : undefined)}
      accessibilityHint={canDelete ? 'กดค้างเพื่อลบบิล' : undefined}
      accessibilityActions={canDelete ? [{ name: 'delete', label: 'ลบบิล' }] : undefined}
      onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'delete' ? askDelete() : undefined)}
      style={[{ backgroundColor: C.surface, borderRadius: 20, paddingLeft: 12, paddingRight: 16, minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow]}
    >
      <IconTile size={48} tint={tint}>
        <Receipt size={22} color={C.ink} />
      </IconTile>
      <View style={{ flex: 1, gap: 4, paddingVertical: 10 }}>
        <T style={{ fontWeight: '600' }} numberOfLines={1}>
          {bill.title || bill.restaurant || 'บิลไม่มีชื่อ'}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ backgroundColor: tag.bg, borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 1 }}>
            <T style={{ color: tag.fg, fontSize: 12, fontWeight: '600' }}>{stageText(progress, closed)}</T>
          </View>
          <T style={{ color: C.muted, fontSize: 12, flex: 1 }} numberOfLines={1}>
            {bill.date ? bill.date.split(' ')[0] : ''}
          </T>
        </View>
      </View>
      <T style={{ fontWeight: '700' }}>{isForeign(bill.currency) ? `${currencyInfo(bill.currency.code).symbol}${total}` : total}</T>
    </Pressable>
  );
}
