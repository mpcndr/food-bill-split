import { useState } from 'react';
import { formatMoney, type Bill, type SplitResult } from '@bill/shared';
import { Card, IssueList } from './ui.tsx';

export function SummaryCard({ bill, split, onCopied }: { bill: Bill; split: SplitResult; onCopied?: () => void }) {
  const [copied, setCopied] = useState(false);
  const name = (id: string) => bill.people.find((p) => p.id === id)?.name ?? '?';
  const sum = split.people.reduce((s, p) => s + p.total, 0);

  const copy = async () => {
    const lines = [
      `${bill.title}${bill.restaurant ? ` — ${bill.restaurant}` : ''}${bill.date ? ` (${bill.date})` : ''}`,
      ...split.people.map((p) => `• ${name(p.personId)}: ${formatMoney(p.total)} ฿`),
      `รวม ${formatMoney(split.grandTotal)} ฿`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      onCopied?.();
    } catch {
      prompt('คัดลอกข้อความนี้', lines.join('\n'));
    }
  };

  const ok = split.statedTotal === null || Math.abs(split.grandTotal - split.statedTotal) < 0.005;

  return (
    <Card title="💳 สรุปยอดแต่ละคน" className="summary" actions={<button onClick={copy}>{copied ? 'คัดลอกแล้ว ✓' : '📋 คัดลอก'}</button>}>
      <table className="summary-table">
        <thead>
          <tr>
            <th>ชื่อ</th>
            <th className="n">อาหาร</th>
            <th className="n">SC/VAT/อื่น</th>
            {split.adjustment !== 0 && <th className="n">ปัดเศษ</th>}
            <th className="n">ต้องจ่าย</th>
          </tr>
        </thead>
        <tbody>
          {split.people.map((p) => (
            <tr key={p.personId}>
              <td>{name(p.personId)}</td>
              <td className="n">{formatMoney(p.items)}</td>
              <td className="n">{formatMoney(p.charges)}</td>
              {split.adjustment !== 0 && <td className="n">{formatMoney(p.adjustment)}</td>}
              <td className="n total">{formatMoney(p.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>รวม</td>
            <td className="n">{formatMoney(split.allocatedItems)}</td>
            <td className="n">{formatMoney(split.chargesTotal)}</td>
            {split.adjustment !== 0 && <td className="n">{formatMoney(split.adjustment)}</td>}
            <td className="n total">{formatMoney(sum)}</td>
          </tr>
        </tfoot>
      </table>
      <dl className="totals">
        <dt>ค่าอาหารทั้งหมด</dt>
        <dd>{formatMoney(split.itemsSubtotal)} ฿</dd>
        <dt>ค่าบริการ / ภาษี / ส่วนลด</dt>
        <dd>{formatMoney(split.chargesTotal)} ฿</dd>
        <dt>คำนวณได้</dt>
        <dd>{formatMoney(split.computedTotal)} ฿</dd>
        <dt>ยอดในใบเสร็จ</dt>
        <dd>{split.statedTotal === null ? <span className="muted">ไม่ได้ใส่</span> : `${formatMoney(split.statedTotal)} ฿`}</dd>
        {split.adjustment !== 0 && (
          <>
            <dt>ปัดเศษให้ตรงใบเสร็จ</dt>
            <dd>{formatMoney(split.adjustment)} ฿</dd>
          </>
        )}
      </dl>
      <p className={`check ${ok && split.issues.every((i) => i.level === 'info') ? 'good' : 'bad'}`}>
        {ok && split.issues.every((i) => i.level === 'info') ? '✅ ผลรวมทุกคนตรงกับยอดบิล' : '⚠️ ยังมีจุดที่ต้องตรวจสอบ'}
      </p>
      <IssueList issues={split.issues} />
    </Card>
  );
}
