/** วันที่ + เวลาของบิลบนเว็บ: ใช้ตัวเลือกของเบราว์เซอร์ (ตัวเลือกของแอปไม่มีบนเว็บ) */
import { createElement } from 'react';
import { formatDateTime, parseDateTime } from '@bill/shared';
import { C } from '../theme';
import { FONT } from '../fonts';

const two = (n: number) => String(n).padStart(2, '0');

export function DateTimeField({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const d = parseDateTime(value);
  const local = d ? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}` : '';
  return createElement('input', {
    type: 'datetime-local',
    'aria-label': 'วันที่และเวลา',
    value: local,
    disabled,
    onChange: (e: { target: { value: string } }) => {
      const t = new Date(e.target.value);
      if (!Number.isNaN(t.getTime())) onChange(formatDateTime(t));
    },
    style: { boxSizing: 'border-box', minHeight: 44, border: 0, borderRadius: 12, padding: '0 10px', background: C.soft, color: C.ink, fontFamily: FONT.regular, fontSize: 16 },
  });
}
