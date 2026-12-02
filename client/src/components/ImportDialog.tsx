import { useRef, useState, type ChangeEvent } from 'react';
import { computeSplit, formatMoney, type ImportResult } from '@bill/shared';
import { importFile } from '../api.ts';
import { Dialog, IssueList } from './ui.tsx';

export function ImportDialog({ onClose, onConfirm }: { onClose: () => void; onConfirm: (r: ImportResult) => void }) {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setFileName(f.name);
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await importFile(f));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const hasError = result?.issues.some((i) => i.level === 'error') ?? false;
  const split = result && result.bill.people.length ? computeSplit(result.bill) : null;
  const name = (id: string) => result?.bill.people.find((p) => p.id === id)?.name ?? '';

  return (
    <Dialog
      title="📥 นำเข้าจาก Google Sheets / Excel"
      onClose={onClose}
      wide
      footer={
        result && (
          <>
            {hasError && <span className="muted">มีข้อผิดพลาด — นำเข้าได้แต่ต้องแก้ช่องที่ไฮไลต์</span>}
            <button onClick={() => ref.current?.click()}>เลือกไฟล์อื่น</button>
            <button className="primary" onClick={() => onConfirm(result)} disabled={!result.bill.people.length}>
              ใช้ข้อมูลนี้
            </button>
          </>
        )
      }
    >
      <p>
        รองรับไฟล์ที่ใช้รูปแบบเดียวกับชีต “หารค่าอาหาร” — ใน Google Sheets เลือก <b>File → Download → Microsoft Excel (.xlsx)</b> หรือ{' '}
        <b>CSV</b> แล้วเลือกไฟล์ที่นี่
      </p>
      <button className="primary" onClick={() => ref.current?.click()} disabled={busy}>
        {busy ? 'กำลังอ่าน…' : 'เลือกไฟล์ .xlsx / .csv'}
      </button>
      <input ref={ref} type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={pick} />
      {error && <p className="notice error">{error}</p>}
      {result && (
        <div className="import-preview">
          <h3>{fileName}</h3>
          <IssueList issues={result.issues} />
          <dl className="totals">
            <dt>ชื่อบิล</dt>
            <dd>{result.bill.title} {result.bill.restaurant && `— ${result.bill.restaurant}`} {result.bill.date}</dd>
            <dt>คนหาร</dt>
            <dd>{result.bill.people.map((p) => p.name).join(', ') || '-'}</dd>
            <dt>ใบเสร็จ</dt>
            <dd>
              {result.bill.receipts
                .map((r) => `#${r.no}${r.table ? ` โต๊ะ ${r.table}` : ''}${r.statedTotal !== null ? ` (${formatMoney(r.statedTotal)} ฿)` : ''}`)
                .join(', ')}
            </dd>
            <dt>รายการ</dt>
            <dd>{result.bill.items.length} รายการ</dd>
            <dt>ค่าใช้จ่ายเพิ่ม</dt>
            <dd>{result.bill.charges.map((c) => `${c.label} ${formatMoney(c.amount)} ฿`).join(', ') || '-'}</dd>
          </dl>
          {split && (
            <table className="summary-table">
              <thead>
                <tr>
                  <th>ชื่อ</th>
                  <th className="n">คำนวณใหม่</th>
                  {result.fileTotals && <th className="n">ในไฟล์</th>}
                </tr>
              </thead>
              <tbody>
                {split.people.map((p) => (
                  <tr key={p.personId}>
                    <td>{name(p.personId)}</td>
                    <td className="n">{formatMoney(p.total)}</td>
                    {result.fileTotals && <td className="n muted">{formatMoney(result.fileTotals[p.personId])}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {split && split.adjustment !== 0 && (
            <p className="muted">ยอดที่คำนวณใหม่รวมการปัดเศษ {formatMoney(split.adjustment)} ฿ ให้ตรงกับยอดในใบเสร็จ</p>
          )}
        </div>
      )}
    </Dialog>
  );
}
