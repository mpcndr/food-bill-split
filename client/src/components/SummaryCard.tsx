import { useState } from 'react';
import { TIP_STEPS, formatMoney, roundUpForTip, type Bill, type SplitResult } from '@bill/shared';
import { Card, IssueList } from './ui.tsx';

interface Props {
  bill: Bill;
  split: SplitResult;
  update: (fn: (b: Bill) => Bill) => void;
  onCopied?: () => void;
  onDonateTip?: (amount: number) => void;
}

export function SummaryCard({ bill, split, update, onCopied, onDonateTip }: Props) {
  const [copied, setCopied] = useState(false);
  const name = (id: string) => bill.people.find((p) => p.id === id)?.name ?? '?';
  const sum = split.people.reduce((s, p) => s + p.total, 0);

  const tipBy = bill.tipBy ?? {};
  const tip = roundUpForTip(split, tipBy);
  const tipById = new Map(tip.rows.map((r) => [r.personId, r]));
  const tipOn = tip.rows.some((r) => r.step > 0);
  const tippers = tip.rows.filter((r) => r.tip > 0).length;
  const setTip = (personId: string, step: number) =>
    update((b) => {
      const next = { ...(b.tipBy ?? {}) };
      if (step > 0) next[personId] = step;
      else delete next[personId];
      return { ...b, tipBy: next };
    });

  const copy = async () => {
    const lines = [
      `${bill.title}${bill.restaurant ? ` — ${bill.restaurant}` : ''}${bill.date ? ` (${bill.date})` : ''}`,
      ...split.people.map((p) => {
        const t = tipById.get(p.personId)!;
        return t.tip > 0
          ? `• ${name(p.personId)}: ${formatMoney(t.pay)} ฿ (ยอดจริง ${formatMoney(p.total)} · ให้น้องขอทาน ${formatMoney(t.tip)})`
          : `• ${name(p.personId)}: ${formatMoney(p.total)} ฿`;
      }),
      `รวม ${formatMoney(split.grandTotal)} ฿`,
      ...(tip.totalTip > 0 ? [`🥣 ปัดเศษให้น้องขอทาน รวม ${formatMoney(tip.totalTip)} ฿`] : []),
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
  const clean = ok && split.issues.every((i) => i.level === 'info');

  return (
    <Card title="💳 สรุปยอดแต่ละคน" className="summary" actions={<button onClick={copy}>{copied ? 'คัดลอกแล้ว ✓' : '📋 คัดลอก'}</button>}>
      <div className="tip-box">
        <div className="tip-head">
          <span className="tip-avatar" aria-hidden="true">🥣</span>
          <div className="tip-text">
            <strong>ปัดเศษ ให้น้องขอทาน (ไม่บังคับ)</strong>
            <span>
              {tippers > 0
                ? `${tippers} คนปัดให้แล้ว · น้องได้ ${formatMoney(tip.totalTip)} ฿`
                : 'ใครอยากปัด เลือกที่ช่อง “ปัดให้น้อง” ในแถวของตัวเอง'}
            </span>
          </div>
        </div>
        {tip.totalTip > 0 && onDonateTip && (
          <button className="primary tip-donate" onClick={() => onDonateTip(tip.totalTip)}>
            โดเนท {formatMoney(tip.totalTip)} ฿ ให้น้อง
          </button>
        )}
      </div>

      <table className="summary-table">
        <thead>
          <tr>
            <th>ชื่อ</th>
            <th className="n">อาหาร</th>
            <th className="n">SC/VAT/อื่น</th>
            {split.adjustment !== 0 && <th className="n">ปัดเศษ</th>}
            <th className="n">ยอดจริง</th>
            <th className="n">ปัดให้น้อง</th>
            {tipOn && <th className="n">โอนจริง</th>}
          </tr>
        </thead>
        <tbody>
          {split.people.map((p) => {
            const t = tipById.get(p.personId)!;
            return (
              <tr key={p.personId}>
                <td>{name(p.personId)}</td>
                <td className="n">{formatMoney(p.items)}</td>
                <td className="n">{formatMoney(p.charges)}</td>
                {split.adjustment !== 0 && <td className="n">{formatMoney(p.adjustment)}</td>}
                <td className={`n ${tipOn ? '' : 'total'}`}>{formatMoney(p.total)}</td>
                <td className="n">
                  <select
                    className="tip-select"
                    aria-label={`${name(p.personId)} ปัดเศษให้น้อง`}
                    value={t.step}
                    onChange={(e) => setTip(p.personId, Number(e.target.value))}
                  >
                    <option value={0}>ไม่ปัด</option>
                    {TIP_STEPS.map((s) => (
                      <option key={s} value={s}>ทีละ {s} ฿</option>
                    ))}
                  </select>
                </td>
                {tipOn && (
                  <td className="n total" title={t.tip ? `ให้น้องขอทาน ${formatMoney(t.tip)} ฿` : 'ลงตัวพอดี'}>
                    {formatMoney(t.pay)}
                    {t.tip > 0 && <div className="tip-mini">+{formatMoney(t.tip)}</div>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>รวม</td>
            <td className="n">{formatMoney(split.allocatedItems)}</td>
            <td className="n">{formatMoney(split.chargesTotal)}</td>
            {split.adjustment !== 0 && <td className="n">{formatMoney(split.adjustment)}</td>}
            <td className={`n ${tipOn ? '' : 'total'}`}>{formatMoney(sum)}</td>
            <td className="n">{tip.totalTip > 0 ? `+${formatMoney(tip.totalTip)}` : ''}</td>
            {tipOn && <td className="n total">{formatMoney(tip.totalPay)}</td>}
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
      <p className={`check ${clean ? 'good' : 'bad'}`}>
        {clean ? '✅ ผลรวมทุกคนตรงกับยอดบิล' : '⚠️ ยังมีจุดที่ต้องตรวจสอบ'}
      </p>
      {tip.totalTip > 0 && (
        <p className="muted small-text">ไฟล์ Excel/CSV ที่ export ยังเป็นยอดจริงตามใบเสร็จ ส่วนที่ปัดขึ้นเป็นเงินโดเนทให้น้องขอทาน</p>
      )}
      <IssueList issues={split.issues} />
    </Card>
  );
}
