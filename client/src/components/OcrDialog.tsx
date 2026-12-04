import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { formatMoney, type ParsedField, type ParsedItem, type ParsedReceipt } from '@bill/shared';
import { ocrImage, parseText } from '../api.ts';
import { prepareReceiptImage } from '../imagePrep.ts';
import { Dialog, NumField, TextField } from './ui.tsx';

interface Props {
  onClose: () => void;
  onConfirm: (parsed: ParsedReceipt) => void;
}

type Step = 'pick' | 'working' | 'review';

export function OcrDialog({ onClose, onConfirm }: Props) {
  const [step, setStep] = useState<Step>('pick');
  const [preview, setPreview] = useState<string | null>(null);
  const [enhance, setEnhance] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedReceipt | null>(null);
  const [rawText, setRawText] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  useEffect(() => {
    if (step !== 'working') return;
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(id);
  }, [step]);

  const run = async (file: File) => {
    setError(null);
    setPreview(URL.createObjectURL(file));
    setStep('working');
    try {
      const img = await prepareReceiptImage(file, enhance);
      const res = await ocrImage(img);
      setParsed(res.parsed);
      setRawText(res.ocr.lines.map((l) => l.text).join('\n'));
      setConfidence(res.ocr.confidence);
      setStep('review');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStep('pick');
    }
  };

  const reparse = async () => {
    try {
      const res = await parseText(rawText);
      setParsed(res.parsed);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void run(f);
  };

  const patchItem = (idx: number, p: Partial<ParsedItem>, field?: ParsedItem['uncertain'][number]) =>
    setParsed((r) =>
      r && {
        ...r,
        items: r.items.map((it, i) =>
          i === idx ? { ...it, ...p, uncertain: field ? it.uncertain.filter((f) => f !== field) : it.uncertain } : it,
        ),
      },
    );

  const patchField = (key: 'subtotal' | 'serviceCharge' | 'vat' | 'discount' | 'total', value: number | null) =>
    setParsed((r) => r && { ...r, [key]: { ...r[key], value, confidence: 100 } });

  const itemsSum = parsed ? parsed.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0) : 0;
  const missingCount = parsed
    ? parsed.items.filter((i) => i.uncertain.length || i.lineTotal === null).length +
      (parsed.total.value === null ? 1 : 0)
    : 0;

  const field = (label: string, key: 'subtotal' | 'serviceCharge' | 'vat' | 'discount' | 'total', f: ParsedField) => (
    <label className="ocr-field">
      <span>{label}</span>
      <NumField
        value={f.value}
        onChange={(v) => patchField(key, v)}
        money
        min={0}
        placeholder="ไม่พบ"
        uncertain={(key === 'total' && f.value === null) || (f.confidence !== null && f.confidence < 70)}
        ariaLabel={label}
      />
    </label>
  );

  return (
    <Dialog
      title="📷 สแกนใบเสร็จ (OCR)"
      onClose={onClose}
      wide
      footer={
        step === 'review' && parsed ? (
          <>
            <span className="muted">
              {missingCount ? `ยังมี ${missingCount} จุดที่ควรตรวจ (ช่องสีส้ม)` : 'ตรวจครบแล้ว'}
            </span>
            <button onClick={() => setStep('pick')}>สแกนใหม่</button>
            <button className="primary" onClick={() => onConfirm(parsed)}>
              เพิ่มเป็นใบเสร็จใหม่
            </button>
          </>
        ) : undefined
      }
    >
      {error && <p className="notice error">อ่านใบเสร็จไม่สำเร็จ: {error}</p>}

      {step === 'pick' && (
        <div className="ocr-pick">
          <p>ถ่ายรูปหรือเลือกรูปใบเสร็จ ให้เห็นตัวหนังสือชัด ๆ วางบนพื้นเรียบ แสงพอ และไม่เอียง</p>
          <div className="row">
            <button className="primary big" onClick={() => cameraRef.current?.click()}>📸 ถ่ายรูป</button>
            <button className="big" onClick={() => fileRef.current?.click()}>🖼️ เลือกรูปจากเครื่อง</button>
          </div>
          <label className="check-label">
            <input type="checkbox" checked={enhance} onChange={(e) => setEnhance(e.target.checked)} /> ปรับภาพให้คมชัด (ขาวดำ + เพิ่มคอนทราสต์)
          </label>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPick} />
        </div>
      )}

      {step === 'working' && (
        <div className="ocr-working">
          {preview && <img src={preview} alt="ใบเสร็จ" className="ocr-preview" />}
          <p>
            <span className="spinner" /> กำลังอ่านใบเสร็จ… {elapsed}s
          </p>
          <p className="muted">ครั้งแรกอาจใช้เวลานานกว่าปกติ เพราะเซิร์ฟเวอร์ต้องโหลดข้อมูลภาษาไทย/อังกฤษ</p>
        </div>
      )}

      {step === 'review' && parsed && (
        <div className="ocr-review">
          <div className="ocr-side">
            {preview && <img src={preview} alt="ใบเสร็จ" className="ocr-preview" />}
            <details>
              <summary>ข้อความที่อ่านได้ {confidence !== null && `(ความมั่นใจ ${confidence}%)`}</summary>
              <textarea value={rawText} onChange={(e) => setRawText(e.target.value)} rows={14} />
              <button onClick={reparse}>อ่านข้อความนี้ใหม่</button>
            </details>
            {parsed.unparsed.length > 0 && (
              <details>
                <summary>บรรทัดที่ไม่ได้ใช้ ({parsed.unparsed.length})</summary>
                <ul className="unparsed">
                  {parsed.unparsed.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <div className="ocr-main">
            {parsed.warnings.length > 0 && (
              <ul className="issues">
                {parsed.warnings.map((w, i) => (
                  <li key={i} className="issue warning">⚠️ {w}</li>
                ))}
              </ul>
            )}
            <div className="ocr-meta">
              <label>ร้าน <TextField value={parsed.restaurant ?? ''} onChange={(v) => setParsed({ ...parsed, restaurant: v || null })} /></label>
              <label>วันที่ <TextField value={parsed.date ?? ''} onChange={(v) => setParsed({ ...parsed, date: v || null })} className="mid" /></label>
              <label>โต๊ะ <TextField value={parsed.table ?? ''} onChange={(v) => setParsed({ ...parsed, table: v || null })} className="short" /></label>
              <label>พนักงาน <TextField value={parsed.staff ?? ''} onChange={(v) => setParsed({ ...parsed, staff: v || null })} className="mid" /></label>
            </div>
            <div className="table-wrap">
              <table className="items">
                <thead>
                  <tr>
                    <th>รหัส</th>
                    <th>รายการ</th>
                    <th>หมายเหตุ</th>
                    <th className="n">ชิ้น</th>
                    <th className="n">ราคารวม ฿</th>
                    <th className="n">มั่นใจ</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.items.map((it, idx) => {
                    const u = new Set(it.uncertain);
                    return (
                      <tr key={idx}>
                        <td><TextField value={it.code} onChange={(v) => patchItem(idx, { code: v }, 'code')} className="short" ariaLabel="รหัส" /></td>
                        <td><TextField value={it.name} onChange={(v) => patchItem(idx, { name: v }, 'name')} className="wide" uncertain={u.has('name')} ariaLabel="รายการ" /></td>
                        <td><TextField value={it.note} onChange={(v) => patchItem(idx, { note: v })} className="mid" ariaLabel="หมายเหตุ" /></td>
                        <td><NumField value={it.qty} onChange={(v) => patchItem(idx, { qty: v }, 'qty')} className="tiny" min={0} uncertain={u.has('qty')} placeholder="?" ariaLabel="จำนวน" /></td>
                        <td><NumField value={it.lineTotal} onChange={(v) => patchItem(idx, { lineTotal: v }, 'lineTotal')} money className="mid" uncertain={u.has('lineTotal') || it.lineTotal === null} placeholder="?" ariaLabel="ราคารวม" /></td>
                        <td className="n muted">{it.confidence ?? '–'}</td>
                        <td>
                          <button className="icon danger" onClick={() => setParsed({ ...parsed, items: parsed.items.filter((_, i) => i !== idx) })} aria-label="ลบ">✕</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <button
              className="add-row"
              onClick={() =>
                setParsed({
                  ...parsed,
                  items: [...parsed.items, { code: '', name: '', note: '', qty: null, unitPrice: null, lineTotal: null, discount: null, options: [], confidence: null, uncertain: ['name', 'qty', 'lineTotal'], raw: '' }],
                })
              }
            >
              + เพิ่มรายการที่ OCR อ่านไม่เจอ
            </button>
            <div className="ocr-totals">
              <p className="muted">รวมรายการที่อ่านได้: {formatMoney(itemsSum)} ฿</p>
              {field('ยอดรวม (Subtotal)', 'subtotal', parsed.subtotal)}
              {field(`Service Charge${parsed.serviceCharge.rate ? ` ${parsed.serviceCharge.rate}%` : ''}`, 'serviceCharge', parsed.serviceCharge)}
              {field(`VAT${parsed.vat.rate ? ` ${parsed.vat.rate}%` : ''}`, 'vat', parsed.vat)}
              {field('ส่วนลด', 'discount', parsed.discount)}
              {field('ยอดสุทธิ (Total)', 'total', parsed.total)}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
