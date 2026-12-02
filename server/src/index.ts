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
  type Bill,
} from '@bill/shared';
import { recognize, shutdownOcr } from './ocr.ts';
import { sheetToXlsx, xlsxToGrid } from './excel.ts';
import { deleteBill, getBill, listBills, saveBill } from './store.ts';
import { validateBill } from './validate.ts';

const PORT = Number(process.env.PORT || 3001);
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

app.use(cors());
app.use(express.json({ limit: '5mb' }));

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

// ── Saved bills ──────────────────────────────────────────────────────
app.get('/api/bills', async (_req, res, next) => {
  try {
    res.json(await listBills());
  } catch (err) {
    next(err);
  }
});

app.get('/api/bills/:id', async (req, res, next) => {
  try {
    const bill = await getBill(req.params.id);
    if (!bill) return void res.status(404).json({ error: 'ไม่พบบิล' });
    res.json(bill);
  } catch (err) {
    next(err);
  }
});

app.put('/api/bills/:id', async (req, res, next) => {
  try {
    const bill = req.body as Bill;
    const errors = validateBill(bill);
    if (errors.length) return void res.status(400).json({ error: 'ข้อมูลบิลไม่ถูกต้อง', details: errors });
    if (bill.id !== req.params.id) return void res.status(400).json({ error: 'id ไม่ตรงกัน' });
    res.json(await saveBill(bill));
  } catch (err) {
    next(err);
  }
});

app.delete('/api/bills/:id', async (req, res, next) => {
  try {
    const ok = await deleteBill(req.params.id);
    res.status(ok ? 204 : 404).end();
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
