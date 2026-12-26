import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, HandCoins, Wallet } from 'lucide-react-native';
import { useOpenBill } from '../../bill/useOpenBill';
import { C, R, shadow } from '../../theme';
import { Avatar, T } from '../ui';
import { useSummary } from './SummaryContext';

/** V8 แบบ 3: คนออกเงินแถวเดียว แตะแล้วเปิดแผ่นเลือก (PayerSheet) */
export function PayerRow() {
  const { closed } = useOpenBill();
  const { payer, pay, iPaid, canPick, setPicking, channelText, chargesText } = useSummary();
  const ok = !!payer && !!pay.kind;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`คนออกเงิน ${payer ? `${payer.name} ${channelText(payer.id)}` : 'ยังไม่ได้เลือก'}${canPick ? ' แตะเพื่อเปลี่ยน' : ''}`}
        disabled={!canPick}
        onPress={() => setPicking(true)}
        style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: R.md, paddingHorizontal: 14, minHeight: 60, borderWidth: ok ? 0 : 1.5, borderColor: C.danger }, shadow]}
      >
        {payer ? <Avatar name={payer.name} size={34} /> : <HandCoins size={20} color={C.danger} />}
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 12, color: C.muted }}>คนออกเงิน</T>
          <T style={{ fontWeight: '500', color: ok ? C.ink : C.danger }} numberOfLines={1}>
            {payer ? `${payer.name}${iPaid ? ' (ฉัน)' : ''}, ${channelText(payer.id)}` : 'ใครออกเงินไปก่อน?'}
          </T>
        </View>
        {canPick ? (
          <>
            <T style={{ color: C.muted, fontSize: 13 }}>{payer ? 'เปลี่ยน' : 'เลือก'}</T>
            <ChevronRight size={16} color={C.muted} />
          </>
        ) : null}
      </Pressable>
      {iPaid && !closed ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/payout')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 }}>
          <Wallet size={14} color={C.accentInk} />
          <T style={{ color: C.accentInk, fontSize: 13 }}>{pay.kind ? 'เปลี่ยนช่องทางรับเงินของฉัน' : 'ใส่ช่องทางรับเงินของฉัน'}</T>
        </Pressable>
      ) : null}
      {chargesText ? <T style={{ fontSize: 12, color: C.muted, textAlign: 'right' }}>{chargesText}</T> : null}
    </>
  );
}
