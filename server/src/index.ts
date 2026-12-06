import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  API_CODE,
  type ConfirmedItem,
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
import { readReceipt, shutdownOcr } from './ocr.ts';
import { learn, saveConfirmed } from './ocrStore.ts';
import { rateToThb } from './fx.ts';
import { sheetToXlsx, xlsxToGrid } from './excel.ts';
import { deleteBill, getBill, listBills, saveBill } from './store.ts';
import { validateBill } from './validate.ts';
import { fail, ok } from './reply.ts';

const PORT = Number(process.env.PORT || 3001);
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

app.use(cors());
const jsonSmall = express.json({ limit: '5mb' });
const jsonLarge = express.json({ limit: '25mb' });
// Receipt photos from the mobile app arrive as base64 JSON (bigger than normal requests).
app.use((req, res, next) => (req.path === '/api/ocr/base64' ? jsonLarge(req, res, next) : jsonSmall(req, res, next)));

app.get('/api/health', (_req, res) => {
  ok(res, { ok: true });
});

// ── OCR ──────────────────────────────────────────────────────────────
app.post('/api/ocr', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return fail(res, 400, API_CODE.INVALID_IMAGE, 'กรุณาแนบรูปใบเสร็จ (field "image")');
    if (!/^image\//.test(req.file.mimetype)) return fail(res, 400, API_CODE.INVALID_IMAGE, 'ไฟล์ต้องเป็นรูปภาพ');
    const { ocr, parsed } = await readReceipt(req.file.buffer);
    ok(res, { ocr, parsed });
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
    if (!b64) return fail(res, 400, API_CODE.INVALID_IMAGE, 'กรุณาส่งรูปใบเสร็จ (field "image" แบบ base64)');
    if (!/^image\//.test(mime)) return fail(res, 400, API_CODE.INVALID_IMAGE, 'ไฟล์ต้องเป็นรูปภาพ');
    const buf = Buffer.from(b64, 'base64');
    if (buf.length < 100) return fail(res, 400, API_CODE.INVALID_IMAGE, 'รูปเสียหรือว่างเปล่า');
    const { ocr, parsed } = await readReceipt(buf);
    ok(res, { ocr, parsed });
  } catch (err) {
    next(err);
  }
});

/** Re-parse text the user corrected by hand (no image needed). */
app.post('/api/ocr/parse', (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text : '';
  ok(res, { parsed: parseReceiptText(text) });
});

/**
 * The person checked a scan and kept these items: learn the corrected names and prices for the
 * next scans, and keep them as ground truth for training (scanId from the OCR reply).
 */
app.post('/api/ocr/feedback', requireUser, async (req, res, next) => {
  try {
    const body = req.body as { scanId?: unknown; items?: unknown };
    const items = Array.isArray(body?.items) ? body.items : null;
    const valid =
      items &&
      items.length <= 200 &&
      items.every(
        (it) =>
          it &&
          typeof it.ocrName === 'string' &&
          typeof it.name === 'string' &&
          it.name.length <= 200 &&
          (it.qty === null || typeof it.qty === 'number') &&
          (it.lineTotal === null || typeof it.lineTotal === 'number'),
      );
    if (!valid) return fail(res, 400, API_CODE.BAD_REQUEST, 'items ต้องเป็นรายการ { ocrName, name, qty, lineTotal }');
    const confirmed = items as ConfirmedItem[];
    const learned = await learn(confirmed);
    const kept = await saveConfirmed(typeof body.scanId === 'string' ? body.scanId : null, confirmed);
    ok(res, { learned, kept });
  } catch (err) {
    next(err);
  }
});

// ── Exchange rates (foreign-currency bills) ─────────────────────────
app.get('/api/fx', async (req, res) => {
  const from = typeof req.query.from === 'string' ? req.query.from.trim().toUpperCase() : '';
  if (!/^[A-Z]{3}$/.test(from)) return fail(res, 400, API_CODE.BAD_REQUEST, 'from ต้องเป็นรหัสสกุลเงิน 3 ตัว เช่น JPY');
  try {
    ok(res, await rateToThb(from));
  } catch {
    fail(res, 502, API_CODE.FX_UNAVAILABLE, 'ดึงอัตราแลกเปลี่ยนไม่ได้ตอนนี้ ใส่อัตราเองได้เลย');
  }
});

// ── Import ───────────────────────────────────────────────────────────
app.post('/api/import', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return fail(res, 400, API_CODE.INVALID_FILE, 'กรุณาแนบไฟล์ (field "file")');
    const name = req.file.originalname.toLowerCase();
    let grid;
    if (name.endsWith('.csv') || req.file.mimetype === 'text/csv') {
      grid = parseCsv(req.file.buffer.toString('utf8'));
    } else if (name.endsWith('.xlsx')) {
      grid = (await xlsxToGrid(req.file.buffer)).grid;
    } else {
      return fail(res, 400, API_CODE.INVALID_FILE, 'รองรับเฉพาะไฟล์ .xlsx หรือ .csv');
    }
    ok(res, importTemplateGrid(grid));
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
    if (errors.length) return fail(res, 400, API_CODE.INVALID_BILL, 'ข้อมูลบิลไม่ถูกต้อง', { details: errors });
    if (!bill.people.length) return fail(res, 400, API_CODE.BAD_REQUEST, 'ต้องมีอย่างน้อย 1 คนก่อน export');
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
  ok(res, issueSession());
});

// ── Saved bills (permissions are decided here only — see shared/src/permissions.ts) ──
/** Bills saved before permissions existed have no owner: the first user to open one becomes its owner. */
const adopt = (bill: Bill, userId: string): Bill => (bill.ownerId ? bill : authorizeChange(null, bill, userId).bill);
const withPerms = (bill: Bill, userId: string) => ({ bill, permissions: permissionsFor(bill, userId) });
const forbidden = (res: Response, violations: Violation[]) =>
  fail(res, 403, API_CODE.FORBIDDEN, violations[0]?.message ?? 'ไม่มีสิทธิ์', { violations });

app.use('/api/bills', requireUser);

app.get('/api/bills', async (req, res, next) => {
  try {
    ok(res, await listBills(req.userId!));
  } catch (err) {
    next(err);
  }
});

app.get('/api/bills/:id', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
    const bill = adopt(stored, req.userId!);
    if (bill !== stored) await saveBill(bill);
    if (!roleOf(bill, req.userId!)) return fail(res, 403, API_CODE.NOT_MEMBER, 'คุณไม่ได้อยู่ในบิลนี้ ขอเข้าร่วมก่อน');
    if (!can(bill, req.userId!, 'bill', 'view')) return fail(res, 403, API_CODE.PENDING_APPROVAL, 'รอเจ้าของบิลอนุมัติก่อนนะ');
    ok(res, withPerms(bill, req.userId!));
  } catch (err) {
    next(err);
  }
});

/** Create or update. The client sends the whole bill; the server checks every change against the matrix. */
app.put('/api/bills/:id', async (req, res, next) => {
  try {
    const next_ = req.body as Bill;
    const errors = validateBill(next_);
    if (errors.length) return fail(res, 400, API_CODE.INVALID_BILL, 'ข้อมูลบิลไม่ถูกต้อง', { details: errors });
    if (next_.id !== req.params.id) return fail(res, 400, API_CODE.BAD_REQUEST, 'id ไม่ตรงกัน');
    const stored = await getBill(next_.id);
    const prev = stored ? adopt(stored, req.userId!) : null;
    const { bill, violations } = authorizeChange(prev, next_, req.userId!);
    if (violations.length) return forbidden(res, violations);
    ok(res, withPerms(await saveBill(bill), req.userId!));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/bills/:id', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
    const bill = adopt(stored, req.userId!);
    if (!can(bill, req.userId!, 'bill', 'delete', { createdBy: bill.ownerId })) {
      return forbidden(res, [{ object: 'bill', action: 'delete', message: 'ลบบิลได้เฉพาะคนที่สร้างบิล' }]);
    }
    await deleteBill(bill.id);
    ok(res, null);
  } catch (err) {
    next(err);
  }
});

/** Delete one item (same rule as a full update: creator only). */
app.delete('/api/bills/:id/items/:itemId', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
    const prev = adopt(stored, req.userId!);
    const { bill, violations } = authorizeChange(prev, { ...prev, items: prev.items.filter((i) => i.id !== req.params.itemId) }, req.userId!);
    if (violations.length) return forbidden(res, violations);
    ok(res, withPerms(await saveBill(bill), req.userId!));
  } catch (err) {
    next(err);
  }
});

/** Ask to join a bill room: you are 'pending' and see nothing until the owner approves you. */
app.post('/api/bills/:id/join', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
    const bill = adopt(stored, req.userId!);
    const role = roleOf(bill, req.userId!);
    if (role && role !== 'pending') return ok(res, { status: 'member', ...withPerms(bill, req.userId!) });
    if (!role) await saveBill({ ...bill, members: { ...(bill.members ?? {}), [req.userId!]: 'pending' as const } });
    // Nothing of the bill goes back until the owner approves.
    ok(res, { status: 'pending' }, { status: 202, code: API_CODE.JOIN_PENDING, message: 'ส่งคำขอแล้ว รอเจ้าของบิลอนุมัติ' });
  } catch (err) {
    next(err);
  }
});

/** Owner only: approve ({ role: 'editor' }), keep waiting ('pending') or remove (null). */
app.put('/api/bills/:id/members/:userId', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
    const role = (req.body as { role?: unknown })?.role;
    if (role !== 'editor' && role !== 'pending' && role !== null) return fail(res, 400, API_CODE.BAD_REQUEST, 'role ต้องเป็น editor, pending หรือ null');
    const { bill, violations } = setMemberRole(adopt(stored, req.userId!), req.userId!, req.params.userId, role);
    if (violations.length) return forbidden(res, violations);
    ok(res, withPerms(await saveBill(bill), req.userId!));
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
  const e = err as { code?: string; type?: string; status?: number };
  if (e?.code === 'LIMIT_FILE_SIZE' || e?.type === 'entity.too.large') return fail(res, 413, API_CODE.TOO_LARGE, 'ไฟล์หรือรูปใหญ่เกินไป');
  if (e?.type === 'entity.parse.failed') return fail(res, 400, API_CODE.BAD_REQUEST, 'JSON ไม่ถูกต้อง');
  fail(res, 500, API_CODE.SERVER_ERROR, message);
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
