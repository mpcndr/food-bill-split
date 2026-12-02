import { useEffect, useState } from 'react';
import type { Bill } from '@bill/shared';
import { deleteBill, getBill, listBills, type BillSummary } from '../api.ts';
import { Dialog } from './ui.tsx';

export function SavedDialog({ onClose, onOpen }: { onClose: () => void; onOpen: (b: Bill) => void }) {
  const [list, setList] = useState<BillSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => listBills().then(setList).catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  return (
    <Dialog title="📂 บิลที่บันทึกไว้" onClose={onClose}>
      {error && <p className="notice error">{error}</p>}
      {!list && !error && <p><span className="spinner" /> กำลังโหลด…</p>}
      {list && !list.length && <p className="muted">ยังไม่มีบิลที่บันทึก</p>}
      <ul className="saved">
        {list?.map((b) => (
          <li key={b.id}>
            <button
              className="link"
              onClick={() => getBill(b.id).then(onOpen).catch((e: Error) => setError(e.message))}
            >
              <strong>{b.title}</strong> {b.restaurant && `— ${b.restaurant}`} <span className="muted">{b.date}</span>
              <br />
              <span className="muted small-text">
                {b.people} คน · {b.items} รายการ · แก้ไขล่าสุด {new Date(b.updatedAt).toLocaleString('th-TH')}
              </span>
            </button>
            <button
              className="icon danger"
              aria-label="ลบ"
              onClick={async () => {
                if (!confirm(`ลบบิล "${b.title}"?`)) return;
                await deleteBill(b.id).catch((e: Error) => setError(e.message));
                void load();
              }}
            >
              🗑
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
