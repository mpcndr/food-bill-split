/**
 * แถบ 4 ขั้นบนหัวบิล: ใส่รายการ → แบ่งกัน → ส่งยอด → เก็บเงิน
 * ขั้นที่ทำแล้วติ๊กเขียว ขั้นที่ต้องทำต่อเป็นสีม่วง บอกให้รู้ว่าอยู่ตรงไหนของบิล
 */
import { Fragment } from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { BillProgress } from '@bill/shared';
import { T } from './ui';
import { C, R, shadow } from '../theme';

const LABELS = ['ใส่รายการ', 'แบ่งกัน', 'ส่งยอด', 'เก็บเงิน'] as const;

export function BillSteps({ progress }: { progress: BillProgress }) {
  const done = [progress.steps.items, progress.steps.split, progress.steps.sent, progress.steps.collected];
  const now = done.findIndex((d) => !d);
  return (
    <View
      accessibilityLabel={`ขั้นตอนบิล ${LABELS.map((l, i) => `${l}${done[i] ? ' เสร็จแล้ว' : i === now ? ' ทำอยู่' : ''}`).join(', ')}`}
      style={[{ flexDirection: 'row', alignItems: 'flex-start', backgroundColor: C.surface, borderRadius: R.lg, paddingVertical: 12, paddingHorizontal: 8 }, shadow]}
    >
      {LABELS.map((label, i) => {
        const bg = done[i] ? C.ok : i === now ? C.strong : C.dim;
        return (
          <Fragment key={label}>
            {i > 0 ? <View style={{ flex: 1, height: 3, borderRadius: 2, marginTop: 12, backgroundColor: done[i - 1] ? C.ok : C.line }} /> : null}
            <View style={{ width: 60, alignItems: 'center', gap: 4 }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                {done[i] ? <Check size={15} color={C.onStrong} strokeWidth={3} /> : <T style={{ color: C.onStrong, fontSize: 13, fontWeight: '600' }}>{i + 1}</T>}
              </View>
              <T style={{ fontSize: 12, color: done[i] || i === now ? C.ink : C.muted, fontWeight: i === now ? '600' : '400' }} numberOfLines={1}>
                {label}
              </T>
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}
