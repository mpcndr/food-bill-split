import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildTemplateSheet,
  computeSplit,
  importTemplateGrid,
  parseCsv,
  parseReceiptText,
  sheetToGrid,
  toCsv,
  authorizeChange,
  can,
  permissionsFor,
  roleOf,
  setMemberRole,
  type Bill,
  type Violation,
} from '@bill/shared';
import { issueSession, requireUser } from './auth.ts';
import { recognize, shutdownOcr } from './ocr.ts';
import { sheetToXlsx, xlsxToGrid } from './excel.ts';
import { deleteBill, getBill, listBills, saveBill } from './store.ts';
import { validateBill } from './validate.ts';

const PORT = Number(process.env.PORT || 3001);
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

app.use(cors());
const jsonSmall = express.json({ limit: '5mb' });
const jsonLarge = express.json({ limit: '25mb' });
// Receipt photos from the mobile app arrive as base64 JSON (bigger than normal requests).
app.use((req, res, next) => (req.path === '/api/ocr/base64' ? jsonLarge(req, res, next) : jsonSmall(req, res, next)));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// ── OCR ──────────────────────────────────────────────────────────────
app.post('/api/ocr', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return void res.status(400).json({ error: 'กรุณาแนบรูปใบเสร็จ (field "image")' });
    if (!/^image\//.test(req.file.mimetype)) return void res.status(400).json({ error: 'ไฟล์ต้องเป็นรูปภาพ' });
    const ocr = await recognize(req.file.buffer);
    const parsed = parseReceiptText(ocr.lines);
    res.json({ ocr, parsed });
  } catch (err) {
    next(err);
  }
});

/**
 * Same as /api/ocr but the image comes as base64 JSON: { image: "<base64>", mimeType: "image/jpeg" }.
 * Used by the mobile app, whose fetch cannot send React Native style FormData file parts.
 */
app.post('/api/ocr/base64', async (req, res, next) => {
  try {
    const b64 = typeof req.body?.image === 'string' ? req.body.image.replace(/^data:[^;]+;base64,/, '') : '';
    const mime = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
    if (!b64) return void res.status(400).json({ error: 'กรุณาส่งรูปใบเสร็จ (field "image" แบบ base64)' });
    if (!/^image\//.test(mime)) return void res.status(400).json({ error: 'ไฟล์ต้องเป็นรูปภาพ' });
    const buf = Buffer.from(b64, 'base64');
    if (buf.length < 100) return void res.status(400).json({ error: 'รูปเสียหรือว่างเปล่า' });
    const ocr = await recognize(buf);
    res.json({ ocr, parsed: parseReceiptText(ocr.lines) });
  } catch (err) {
    next(err);
  }
});

/** Re-parse text the user corrected by hand (no image needed). */
app.post('/api/ocr/parse', (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text : '';
  res.json({ parsed: parseReceiptText(text) });
});

// ── Import ───────────────────────────────────────────────────────────
app.post('/api/import', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return void res.status(400).json({ error: 'กรุณาแนบไฟล์ (field "file")' });
    const name = req.file.originalname.toLowerCase();
    let grid;
    if (name.endsWith('.csv') || req.file.mimetype === 'text/csv') {
      grid = parseCsv(req.file.buffer.toString('utf8'));
    } else if (name.endsWith('.xlsx')) {
      grid = (await xlsxToGrid(req.file.buffer)).grid;
    } else {
      return void res.status(400).json({ error: 'รองรับเฉพาะไฟล์ .xlsx หรือ .csv' });
    }
    res.json(importTemplateGrid(grid));
  } catch (err) {
    next(err);
  }
});

// ── Export ───────────────────────────────────────────────────────────
function safeFileName(bill: Bill) {
  const base = [bill.title, bill.restaurant, bill.date].filter(Boolean).join(' ') || 'bill';
  return base.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80);
}

app.post('/api/export', async (req, res, next) => {
  try {
    const bill = req.body?.bill as Bill;
    const errors = validateBill(bill);
    if (errors.length) return void res.status(400).json({ error: 'ข้อมูลบิลไม่ถูกต้อง', details: errors });
    if (!bill.people.length) return void res.status(400).json({ error: 'ต้องมีอย่างน้อย 1 คนก่อน export' });
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    const spec = buildTemplateSheet(bill, computeSplit(bill));
    const fileName = `${safeFileName(bill)}.${format}`;
    res.setHeader('Content-Disposition', `attachment; filename="bill.${format}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    if (format === 'csv') {
      res.type('text/csv; charset=utf-8').send(toCsv(sheetToGrid(spec)));
    } else {
      const buf = await sheetToXlsx(spec, bill.title);
      res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buf);
    }
  } catch (err) {
    next(err);
  }
});

// ── Session ──────────────────────────────────────────────────────────
app.post('/api/session', (_req, res) => {
  res.json(issueSession());
});

// ── Saved bills (permissions are decided here only — see shared/src/permissions.ts) ──
/** Bills saved before permissions existed have no owner: the first user to open one becomes its owner. */
const adopt = (bill: Bill, userId: string): Bill => (bill.ownerId ? bill : authorizeChange(null, bill, userId).bill);
const withPerms = (bill: Bill, userId: string) => ({ bill, permissions: permissionsFor(bill, userId) });
const forbidden = (res: Response, violations: Violation[]) =>
  void res.status(403).json({ error: violations[0]?.message ?? 'ไม่มีสิทธิ์', violations });

app.use('/api/bills', requireUser);

app.get('/api/bills', async (req, res, next) => {
  try {
    res.json(await listBills(req.userId!));
  } catch (err) {
    next(err);
  }
});

app.get('/api/bills/:id', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return void res.status(404).json({ error: 'ไม่พบบิล' });
    const bill = adopt(stored, req.userId!);
    if (bill !== stored) await saveBill(bill);
    if (!roleOf(bill, req.userId!)) return void res.status(403).json({ error: 'คุณไม่ได้อยู่ในบิลนี้ — ขอเข้าร่วมก่อน' });
    if (!can(bill, req.userId!, 'bill', 'view')) return void res.status(403).json({ error: 'รอเจ้าของบิลอนุมัติก่อนนะ', pending: true });
    res.json(withPerms(bill, req.userId!));
  } catch (err) {
    next(err);
  }
});

/** Create or update. The client sends the whole bill; the server checks every change against the matrix. */
app.put('/api/bills/:id', async (req, res, next) => {
  try {
    const next_ = req.body as Bill;
    const errors = validateBill(next_);
    if (errors.length) return void res.status(400).json({ error: 'ข้อมูลบิลไม่ถูกต้อง', details: errors });
    if (next_.id !== req.params.id) return void res.status(400).json({ error: 'id ไม่ตรงกัน' });
    const stored = await getBill(next_.id);
    const prev = stored ? adopt(stored, req.userId!) : null;
    const { bill, violations } = authorizeChange(prev, next_, req.userId!);
    if (violations.length) return forbidden(res, violations);
    res.json(withPerms(await saveBill(bill), req.userId!));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/bills/:id', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return void res.status(404).json({ error: 'ไม่พบบิล' });
    const bill = adopt(stored, req.userId!);
    if (!can(bill, req.userId!, 'bill', 'delete', { createdBy: bill.ownerId })) {
      return forbidden(res, [{ object: 'bill', action: 'delete', message: 'ลบบิลได้เฉพาะคนที่สร้างบิล' }]);
    }
    await deleteBill(bill.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/** Delete one item (same rule as a full update: creator only). */
app.delete('/api/bills/:id/items/:itemId', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return void res.status(404).json({ error: 'ไม่พบบิล' });
    const prev = adopt(stored, req.userId!);
    const { bill, violations } = authorizeChange(prev, { ...prev, items: prev.items.filter((i) => i.id !== req.params.itemId) }, req.userId!);
    if (violations.length) return forbidden(res, violations);
    res.json(withPerms(await saveBill(bill), req.userId!));
  } catch (err) {
    next(err);
  }
});

/** Ask to join a bill room: you are 'pending' and see nothing until the owner approves you. */
app.post('/api/bills/:id/join', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return void res.status(404).json({ error: 'ไม่พบบิล' });
    const bill = adopt(stored, req.userId!);
    const role = roleOf(bill, req.userId!);
    if (role && role !== 'pending') return void res.json({ status: 'member', ...withPerms(bill, req.userId!) });
    if (!role) await saveBill({ ...bill, members: { ...(bill.members ?? {}), [req.userId!]: 'pending' as const } });
    // Nothing of the bill goes back until the owner approves.
    res.status(202).json({ status: 'pending' });
  } catch (err) {
    next(err);
  }
});

/** Owner only: approve ({ role: 'editor' }), keep waiting ('pending') or remove (null). */
app.put('/api/bills/:id/members/:userId', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return void res.status(404).json({ error: 'ไม่พบบิล' });
    const role = (req.body as { role?: unknown })?.role;
    if (role !== 'editor' && role !== 'pending' && role !== null) return void res.status(400).json({ error: 'role ต้องเป็น editor, pending หรือ null' });
    const { bill, violations } = setMemberRole(adopt(stored, req.userId!), req.userId!, req.params.userId, role);
    if (violations.length) return forbidden(res, violations);
    res.json(withPerms(await saveBill(bill), req.userId!));
  } catch (err) {
    next(err);
  }
});

// ── Static client (production) ───────────────────────────────────────
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(err);
  const status = (err as { code?: string })?.code === 'LIMIT_FILE_SIZE' ? 413 : 500;
  res.status(status).json({ error: status === 413 ? 'ไฟล์ใหญ่เกินไป (สูงสุด 15MB)' : message });
});

const server = app.listen(PORT, () => {
  console.log(`API ready on http://localhost:${PORT}`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    server.close();
    await shutdownOcr();
    process.exit(0);
  });
}
