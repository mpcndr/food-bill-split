/**
 * แถบ 4 ขั้นบนหัวบิล: ใส่รายการ → แบ่งกัน → ส่งยอด → เก็บเงิน
 * v6: ขั้นที่ทำแล้วติ๊กม่วงอ่อนต่อด้วยเส้นประม่วง ขั้นที่ทำอยู่สีม่วงมีวงเรือง ขั้นต่อไปเป็นวงโปร่ง
 */
import { Fragment } from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { BillProgress } from '@bill/shared';
import Svg, { Line } from 'react-native-svg';
import { T } from './ui';
import { C, R, shadow } from '../theme';

const LABELS = ['ใส่รายการ', 'แบ่งกัน', 'ส่งยอด', 'เก็บเงิน'] as const;

function Link({ on }: { on: boolean }) {
  return (
    <View style={{ flex: 1, height: 2, marginTop: 16 }}>
      <Svg width="100%" height={2}>
        <Line x1="0" y1="1" x2="100%" y2="1" stroke={on ? C.strong : C.line} strokeWidth={2} strokeDasharray="5 4" />
      </Svg>
    </View>
  );
}

export function BillSteps({ progress }: { progress: BillProgress }) {
  const done = [progress.steps.items, progress.steps.split, progress.steps.sent, progress.steps.collected];
  const now = done.findIndex((d) => !d);
  return (
    <View
      accessibilityLabel={`ขั้นตอนบิล ${LABELS.map((l, i) => `${l}${done[i] ? ' เสร็จแล้ว' : i === now ? ' ทำอยู่' : ''}`).join(', ')}`}
      style={[{ flexDirection: 'row', alignItems: 'flex-start', backgroundColor: C.surface, borderRadius: R.lg, paddingVertical: 10, paddingHorizontal: 8 }, shadow]}
    >
      {LABELS.map((label, i) => (
        <Fragment key={label}>
          {i > 0 ? <Link on={done[i - 1]} /> : null}
          <View style={{ width: 60, alignItems: 'center', gap: 2 }}>
            {/* วงนอกคือวงเรืองของขั้นที่ทำอยู่ ขั้นอื่นโปร่ง */}
            <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: i === now ? C.accentSoft : 'transparent' }}>
              {done[i] ? (
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Check size={15} color={C.accentInk} strokeWidth={3} />
                </View>
              ) : i === now ? (
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.strong, alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ color: C.onStrong, fontSize: 13, fontWeight: '500' }}>{i + 1}</T>
                </View>
              ) : (
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ color: C.muted, fontSize: 13, fontWeight: '500' }}>{i + 1}</T>
                </View>
              )}
            </View>
            <T style={{ fontSize: 12, color: i === now ? C.accentInk : done[i] ? C.ink : C.muted, fontWeight: i === now ? '500' : '300' }} numberOfLines={1}>
              {label}
            </T>
          </View>
        </Fragment>
      ))}
    </View>
  );
}
