import { useState } from 'react';
import {
  formatMoney,
  newCharge,
  receiptSubtotal,
  standardCharges,
  type Bill,
  type Charge,
  type ChargeKind,
  type ChargeSplit,
} from '@bill/shared';
import { Card, NumField, TextField } from './ui.tsx';

const KIND_LABEL: Record<ChargeKind, string> = {
  service: 'Service Charge',
  vat: 'VAT / ภาษี',
  discount: 'ส่วนลด',
  other: 'อื่น ๆ',
};

export function ChargesCard({ bill, update }: { bill: Bill; update: (fn: (b: Bill) => Bill) => void }) {
  const [scRate, setScRate] = useState<number | null>(10);
  const [vatRate, setVatRate] = useState<number | null>(7);

  const patch = (id: string, p: Partial<Charge>) =>
    update((b) => ({ ...b, charges: b.charges.map((c) => (c.id === id ? { ...c, ...p } : c)) }));

  const add = (kind: ChargeKind) => update((b) => ({ ...b, charges: [...b.charges, newCharge({ kind })] }));

  const autoCalc = () => {
    const existing = bill.charges.filter((c) => c.kind === 'service' || c.kind === 'vat');
    if (existing.length && !confirm('แทนที่ Service Charge / VAT เดิมด้วยค่าที่คำนวณใหม่ (แยกตามใบเสร็จ)?')) return;
    update((b) => {
      const kept = b.charges.filter((c) => c.kind !== 'service' && c.kind !== 'vat');
      const added: Charge[] = [];
      for (const r of [...b.receipts].sort((x, y) => x.no - y.no)) {
        const sub = receiptSubtotal(b, r.id);
        if (!sub) continue;
        const { service, vat } = standardCharges(sub, scRate, vatRate);
        if (service !== null) added.push(newCharge({ kind: 'service', amount: service, rate: scRate, receiptId: r.id }));
        if (vat !== null) added.push(newCharge({ kind: 'vat', amount: vat, rate: vatRate, receiptId: r.id }));
      }
      return { ...b, charges: [...added, ...kept] };
    });
  };

  return (
    <Card
      title="➕ ค่าบริการ ภาษี ส่วนลด"
      actions={
        <>
          <button onClick={() => add('service')}>+ SC</button>
          <button onClick={() => add('vat')}>+ VAT</button>
          <button onClick={() => add('discount')}>+ ส่วนลด</button>
          <button onClick={() => add('other')}>+ อื่น ๆ</button>
        </>
      }
    >
      <div className="auto-calc">
        <span>คำนวณจากยอดรายการ:</span>
        <label>
          SC <NumField value={scRate} onChange={setScRate} className="tiny" min={0} ariaLabel="SC %" /> %
        </label>
        <label>
          VAT <NumField value={vatRate} onChange={setVatRate} className="tiny" min={0} ariaLabel="VAT %" /> %
        </label>
        <button onClick={autoCalc}>คำนวณ</button>
        <span className="hint">VAT คิดจาก (ค่าอาหาร + SC) เหมือนใบเสร็จร้านอาหารทั่วไป</span>
      </div>
      {bill.charges.length === 0 ? (
        <p className="muted">ไม่มีค่าใช้จ่ายเพิ่มเติม</p>
      ) : (
        <div className="table-wrap">
          <table className="charges">
            <thead>
              <tr>
                <th>ประเภท</th>
                <th>ชื่อ</th>
                <th className="n">จำนวนเงิน ฿</th>
                <th className="n">%</th>
                <th>ใบเสร็จ</th>
                <th>วิธีหาร</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {bill.charges.map((c) => (
                <tr key={c.id}>
                  <td>
                    <select value={c.kind} onChange={(e) => patch(c.id, { kind: e.target.value as ChargeKind })}>
                      {Object.entries(KIND_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <TextField value={c.label} onChange={(v) => patch(c.id, { label: v })} className="mid" ariaLabel="ชื่อ" />
                  </td>
                  <td>
                    <NumField value={c.amount} onChange={(v) => patch(c.id, { amount: v ?? 0 })} money min={0} className="mid" ariaLabel="จำนวนเงิน" />
                    {c.kind === 'discount' && <span className="muted"> (หักออก)</span>}
                  </td>
                  <td>
                    <NumField value={c.rate ?? null} onChange={(v) => patch(c.id, { rate: v })} className="tiny" min={0} ariaLabel="อัตรา %" />
                  </td>
                  <td>
                    <select value={c.receiptId ?? ''} onChange={(e) => patch(c.id, { receiptId: e.target.value || null })}>
                      <option value="">ทั้งบิล</option>
                      {bill.receipts.map((r) => (
                        <option key={r.id} value={r.id}>#{r.no}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select value={c.split} onChange={(e) => patch(c.id, { split: e.target.value as ChargeSplit })}>
                      <option value="equal">หารเท่ากัน</option>
                      <option value="proportional">ตามสัดส่วนที่กิน</option>
                    </select>
                  </td>
                  <td>
                    <button className="icon danger" onClick={() => update((b) => ({ ...b, charges: b.charges.filter((x) => x.id !== c.id) }))} aria-label="ลบ">✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {bill.charges.length > 0 && (
        <p className="muted small-text">
          รวม {formatMoney(bill.charges.reduce((s, c) => s + (c.kind === 'discount' ? -c.amount : c.amount), 0))} ฿
        </p>
      )}
    </Card>
  );
}
