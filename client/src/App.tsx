import { useCallback, useEffect, useMemo, useState } from 'react';
import { addParsedReceipt, computeSplit, emptyBill, type Bill, type SplitMode } from '@bill/shared';
import { exportBill, saveBill } from './api.ts';
import { PeopleCard } from './components/PeopleCard.tsx';
import { ItemsCard } from './components/ItemsCard.tsx';
import { ChargesCard } from './components/ChargesCard.tsx';
import { SummaryCard } from './components/SummaryCard.tsx';
import { OcrDialog } from './components/OcrDialog.tsx';
import { ImportDialog } from './components/ImportDialog.tsx';
import { SavedDialog } from './components/SavedDialog.tsx';
import { Card, TextField } from './components/ui.tsx';
import { DonateDialog, markAsked, markDonated, shouldBeg } from './components/DonateDialog.tsx';

const DRAFT_KEY = 'food-bill-split:draft';

function loadDraft(): Bill {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) return JSON.parse(raw) as Bill;
  } catch {
    /* storage unavailable or corrupt */
  }
  return emptyBill();
}

type DialogName = 'ocr' | 'import' | 'saved' | 'donate' | null;

export default function App() {
  const [bill, setBill] = useState<Bill>(loadDraft);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tipAmount, setTipAmount] = useState<number | undefined>(undefined);

  const update = useCallback((fn: (b: Bill) => Bill) => setBill((b) => ({ ...fn(b), updatedAt: new Date().toISOString() })), []);
  const split = useMemo(() => computeSplit(bill), [bill]);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(bill));
    } catch {
      /* ignore */
    }
  }, [bill]);

  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(null), 4000);
    return () => clearTimeout(t);
  }, [status]);

  /** ใช้งานเสร็จ → ขอทานออกมาขอโดเนท (ไม่ถี่เกินไป) */
  const beg = () => {
    if (!shouldBeg()) return;
    markAsked();
    setTimeout(() => setDialog('donate'), 600);
  };

  const run = async (label: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await fn();
      setStatus({ kind: 'ok', text: label });
      after?.();
    } catch (e) {
      setStatus({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const newBill = () => {
    if (bill.items.length && !confirm('เริ่มบิลใหม่? ข้อมูลที่ยังไม่ได้บันทึกจะหายไป')) return;
    setBill(emptyBill());
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>🍱 ขอทาน</h1>
        <nav className="toolbar">
          <button onClick={newBill}>📄 ใหม่</button>
          <button onClick={() => setDialog('ocr')}>📷 สแกน</button>
          <button onClick={() => setDialog('import')}>📥 นำเข้า</button>
          <button onClick={() => setDialog('saved')}>📂 เปิด</button>
          <button disabled={busy} onClick={() => run('บันทึกแล้ว', async () => setBill(await saveBill(bill)))}>💾 บันทึก</button>
          <button className="primary" disabled={busy} onClick={() => run('ดาวน์โหลด Excel แล้ว', () => exportBill(bill, 'xlsx'), beg)}>
            ⬇️ Excel
          </button>
          <button disabled={busy} onClick={() => run('ดาวน์โหลด CSV แล้ว', () => exportBill(bill, 'csv'), beg)}>⬇️ CSV</button>
          <button onClick={() => { setTipAmount(undefined); setDialog('donate'); }} title="เลี้ยงข้าวขอทานหน่อย">🥣 โดเนท</button>
        </nav>
      </header>

      {status && <div className={`toast ${status.kind}`} role="status">{status.text}</div>}

      <main className="layout">
        <div className="col-main">
          <Card title="📝 ข้อมูลบิล">
            <div className="grid-form">
              <label>
                ชื่อบิล
                <TextField value={bill.title} onChange={(v) => update((b) => ({ ...b, title: v }))} />
              </label>
              <label>
                ร้าน
                <TextField value={bill.restaurant} onChange={(v) => update((b) => ({ ...b, restaurant: v }))} />
              </label>
              <label>
                วันที่
                <TextField value={bill.date} onChange={(v) => update((b) => ({ ...b, date: v }))} placeholder="dd/mm/yy" />
              </label>
              <label>
                วิธีหาร
                <select value={bill.splitMode} onChange={(e) => update((b) => ({ ...b, splitMode: e.target.value as SplitMode }))}>
                  <option value="by-item">ตามรายการที่แต่ละคนกิน</option>
                  <option value="equal">หารเท่ากันทุกคน</option>
                </select>
              </label>
            </div>
            <label className="check-label">
              <input
                type="checkbox"
                checked={bill.matchStatedTotal}
                onChange={(e) => update((b) => ({ ...b, matchStatedTotal: e.target.checked }))}
              />
              ปรับเศษสตางค์ให้ผลรวมตรงกับยอดที่พิมพ์ในใบเสร็จ (เมื่อต่างกันไม่เกิน {1 + bill.receipts.length} ฿)
            </label>
          </Card>
          <PeopleCard bill={bill} update={update} />
          <ItemsCard bill={bill} split={split} update={update} onScan={() => setDialog('ocr')} />
          <ChargesCard bill={bill} update={update} />
        </div>
        <aside className="col-side">
          <SummaryCard
            bill={bill}
            split={split}
            update={update}
            onCopied={beg}
            onDonateTip={(amount) => {
              markAsked();
              setTipAmount(amount);
              setDialog('donate');
            }}
          />
        </aside>
      </main>

      {dialog === 'ocr' && (
        <OcrDialog
          onClose={() => setDialog(null)}
          onConfirm={(parsed) => {
            update((b) => addParsedReceipt(b, parsed));
            setDialog(null);
            setStatus({ kind: 'ok', text: `เพิ่ม ${parsed.items.length} รายการจากใบเสร็จแล้ว — ระบุว่าใครกินอะไรได้เลย` });
          }}
        />
      )}
      {dialog === 'import' && (
        <ImportDialog
          onClose={() => setDialog(null)}
          onConfirm={(r) => {
            if (bill.items.length && !confirm('แทนที่บิลปัจจุบันด้วยข้อมูลจากไฟล์?')) return;
            setBill(r.bill);
            setDialog(null);
            setStatus({ kind: 'ok', text: 'นำเข้าข้อมูลแล้ว' });
          }}
        />
      )}
      {dialog === 'donate' && (
        <DonateDialog
          tipAmount={tipAmount}
          onClose={() => {
            setDialog(null);
            setTipAmount(undefined);
          }}
          onDonated={markDonated}
        />
      )}
      {dialog === 'saved' && (
        <SavedDialog
          onClose={() => setDialog(null)}
          onOpen={(b) => {
            if (bill.items.length && bill.id !== b.id && !confirm('เปิดบิลนี้แทนบิลปัจจุบัน?')) return;
            setBill(b);
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}
