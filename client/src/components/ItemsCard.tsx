import { Fragment } from 'react';
import {
  formatMoney,
  newItem,
  newReceipt,
  receiptSubtotal,
  type Bill,
  type BillItem,
  type ItemField,
  type Receipt,
  type SplitResult,
} from '@bill/shared';
import { Card, NumField, TextField } from './ui.tsx';

interface Props {
  bill: Bill;
  split: SplitResult;
  update: (fn: (b: Bill) => Bill) => void;
  onScan: () => void;
}

export function ItemsCard({ bill, split, update, onScan }: Props) {
  const byItem = bill.splitMode === 'by-item';
  const splitById = new Map(split.items.map((s) => [s.itemId, s]));

  const patchItem = (id: string, patch: Partial<BillItem>, touched?: ItemField) =>
    update((b) => ({
      ...b,
      items: b.items.map((i) => {
        if (i.id !== id) return i;
        const next = { ...i, ...patch };
        if (touched && next.uncertain) {
          const left = next.uncertain.filter((f) => f !== touched);
          if (left.length) next.uncertain = left;
          else delete next.uncertain;
        }
        return next;
      }),
    }));

  const setShare = (item: BillItem, personId: string, v: number | null) =>
    patchItem(item.id, { shares: { ...item.shares, [personId]: v ?? 0 } });

  const patchReceipt = (id: string, patch: Partial<Receipt>) =>
    update((b) => ({ ...b, receipts: b.receipts.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  const addItem = (receiptId: string) => update((b) => ({ ...b, items: [...b.items, newItem(receiptId)] }));

  const removeItem = (id: string) => update((b) => ({ ...b, items: b.items.filter((i) => i.id !== id) }));

  const moveItem = (id: string, dir: -1 | 1) =>
    update((b) => {
      const items = [...b.items];
      const idx = items.findIndex((i) => i.id === id);
      let j = idx + dir;
      while (j >= 0 && j < items.length && items[j].receiptId !== items[idx].receiptId) j += dir;
      if (j < 0 || j >= items.length) return b;
      [items[idx], items[j]] = [items[j], items[idx]];
      return { ...b, items };
    });

  const addReceipt = () =>
    update((b) => ({ ...b, receipts: [...b.receipts, newReceipt(Math.max(0, ...b.receipts.map((r) => r.no)) + 1)] }));

  const removeReceipt = (r: Receipt) => {
    const count = bill.items.filter((i) => i.receiptId === r.id).length;
    if (bill.receipts.length === 1) return alert('ต้องมีอย่างน้อย 1 ใบเสร็จ');
    if (count && !confirm(`ลบใบเสร็จที่ ${r.no} และรายการ ${count} รายการ?`)) return;
    update((b) => ({
      ...b,
      receipts: b.receipts.filter((x) => x.id !== r.id),
      items: b.items.filter((i) => i.receiptId !== r.id),
      charges: b.charges.filter((c) => c.receiptId !== r.id),
    }));
  };

  const everyone = (item: BillItem) =>
    patchItem(item.id, { shares: Object.fromEntries(bill.people.map((p) => [p.id, 1])) });

  const receipts = [...bill.receipts].sort((a, b) => a.no - b.no);
  const uncertainCount = bill.items.filter((i) => i.uncertain?.length).length;

  return (
    <Card
      title="🧾 รายการอาหาร"
      actions={
        <>
          <button onClick={onScan}>📷 สแกนใบเสร็จ</button>
          <button onClick={addReceipt}>+ ใบเสร็จ</button>
        </>
      }
    >
      {uncertainCount > 0 && (
        <p className="notice warn">
          มี {uncertainCount} รายการที่ช่องสีส้มยังต้องตรวจสอบ (อ่านไม่ชัดหรือไม่มีข้อมูล) — แก้ไขแล้วไฮไลต์จะหายไป
        </p>
      )}
      {byItem && bill.people.length > 0 && (
        <p className="hint">ใส่จำนวนที่แต่ละคนกินในช่องสีเหลือง (0 หรือว่าง = ไม่ได้กิน) แชร์กันได้ เช่น 0.5 / 1.5</p>
      )}
      {receipts.map((r) => {
        const items = bill.items.filter((i) => i.receiptId === r.id);
        const subtotal = receiptSubtotal(bill, r.id);
        return (
          <div className="receipt" key={r.id}>
            <div className="receipt-head">
              <strong>ใบเสร็จ #{r.no}</strong>
              <label>
                โต๊ะ <TextField value={r.table} onChange={(v) => patchReceipt(r.id, { table: v })} className="short" ariaLabel="โต๊ะ" />
              </label>
              <label>
                พนักงาน <TextField value={r.staff} onChange={(v) => patchReceipt(r.id, { staff: v })} className="mid" ariaLabel="พนักงาน" />
              </label>
              <label title="ยอดสุทธิที่พิมพ์ในใบเสร็จ ใช้ตรวจว่ากรอกครบ">
                ยอดในใบเสร็จ ฿
                <NumField value={r.statedTotal} onChange={(v) => patchReceipt(r.id, { statedTotal: v })} money className="mid" min={0} ariaLabel="ยอดในใบเสร็จ" />
              </label>
              <span className="muted">รวมรายการ {formatMoney(subtotal)} ฿</span>
              <button className="icon danger" onClick={() => removeReceipt(r)} aria-label={`ลบใบเสร็จ ${r.no}`}>🗑</button>
            </div>
            <div className="table-wrap">
              <table className="items">
                <thead>
                  <tr>
                    <th className="sticky-col">รายการ</th>
                    <th>รหัส</th>
                    <th>คำแปล (ไทย)</th>
                    <th>หมายเหตุ</th>
                    <th className="n">ชิ้น</th>
                    <th className="n">ราคารวม ฿</th>
                    {byItem &&
                      bill.people.map((p) => (
                        <th key={p.id} className="share-h" title={p.name}>
                          {p.name}
                        </th>
                      ))}
                    {byItem && <th className="n">฿/ส่วน</th>}
                    <th>✔</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const sp = splitById.get(item.id);
                    const u = new Set(item.uncertain ?? []);
                    return (
                      <tr key={item.id} className={sp?.ok ? '' : 'row-bad'}>
                        <td className="sticky-col">
                          <TextField value={item.name} onChange={(v) => patchItem(item.id, { name: v }, 'name')} placeholder="ชื่อรายการ" uncertain={u.has('name')} className="wide" />
                        </td>
                        <td>
                          <TextField value={item.code} onChange={(v) => patchItem(item.id, { code: v }, 'code')} className="short" ariaLabel="รหัส" uncertain={u.has('code')} />
                        </td>
                        <td>
                          <TextField value={item.nameTh} onChange={(v) => patchItem(item.id, { nameTh: v })} className="mid" ariaLabel="คำแปล" />
                        </td>
                        <td>
                          <TextField value={item.note} onChange={(v) => patchItem(item.id, { note: v })} className="mid" ariaLabel="หมายเหตุ" />
                        </td>
                        <td>
                          <NumField value={item.qty} onChange={(v) => patchItem(item.id, { qty: v }, 'qty')} className="tiny" min={0} ariaLabel="จำนวน" uncertain={u.has('qty')} placeholder="?" />
                        </td>
                        <td>
                          <NumField value={item.lineTotal} onChange={(v) => patchItem(item.id, { lineTotal: v }, 'lineTotal')} money className="mid" ariaLabel="ราคารวม" uncertain={u.has('lineTotal') || item.lineTotal === null} placeholder="?" />
                        </td>
                        {byItem &&
                          bill.people.map((p) => (
                            <td key={p.id} className="share">
                              <NumField
                                value={item.shares[p.id] ? item.shares[p.id] : null}
                                onChange={(v) => setShare(item, p.id, v)}
                                className="tiny share-in"
                                min={0}
                                placeholder="0"
                                ariaLabel={`${p.name} กิน`}
                              />
                            </td>
                          ))}
                        {byItem && <td className="n muted">{sp?.pricePerPortion != null ? formatMoney(sp.pricePerPortion) : ''}</td>}
                        <td className="c">{sp?.ok ? '✅' : '❌'}</td>
                        <td className="actions">
                          {byItem && (
                            <Fragment>
                              <button className="small" onClick={() => everyone(item)} title="ทุกคนกินคนละ 1 ส่วน">ทุกคน</button>
                              <button className="small" onClick={() => patchItem(item.id, { shares: {} })} title="ล้างจำนวนที่กิน">ล้าง</button>
                            </Fragment>
                          )}
                          <button className="icon" onClick={() => moveItem(item.id, -1)} aria-label="เลื่อนขึ้น">↑</button>
                          <button className="icon" onClick={() => moveItem(item.id, 1)} aria-label="เลื่อนลง">↓</button>
                          <button className="icon danger" onClick={() => removeItem(item.id)} aria-label="ลบรายการ">✕</button>
                        </td>
                      </tr>
                    );
                  })}
                  {!items.length && (
                    <tr>
                      <td colSpan={8 + (byItem ? bill.people.length + 1 : 0)} className="muted c">
                        ยังไม่มีรายการ — กด “+ เพิ่มรายการ” หรือ “📷 สแกนใบเสร็จ”
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <button className="add-row" onClick={() => addItem(r.id)}>+ เพิ่มรายการ</button>
          </div>
        );
      })}
    </Card>
  );
}
