import './env.ts';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mergeBill,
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
  APP_BUILT,
  APP_VERSION,
  type Bill,
  type Violation,
} from '@bill/shared';
import { issueSession, requireUser, sessionFor, webSession } from './auth.ts';
import {
  enabledProviders,
  handleCallback,
  isAppReturnUrl,
  profileOf,
  redeemCode,
  signIn,
  startUrl,
  verifyAppleToken,
  type Identity,
} from './accounts.ts';
import { readReceipt, ocrStatus, shutdownOcr } from './ocr.ts';
import { learn, saveConfirmed } from './ocrStore.ts';
import { rateToThb } from './fx.ts';
import { sheetToXlsx, xlsxToGrid } from './excel.ts';
import { changeBill, deleteBill, getBill, listBills, mergeUser, saveBill, wasDeleted } from './store.ts';
import { billForCode, cleanName, forgetBill, getName, inviteCode, mergeName, namesOf, NAME_MAX, setName } from './rooms.ts';
import { admit, billForKey, freeNames, KEY_RE, linkKey, linkPage } from './links.ts';
import { validateBill } from './validate.ts';
import { fail, ok } from './reply.ts';
import { errorPage } from './errorPage.ts';
import { closeDb, describeDbError, requireSchema } from './db.ts';
import { importJsonIfFirstRun } from './importJson.ts';
import { rateLimit } from './limit.ts';
import { parseFeedback, saveFeedback } from './feedback.ts';
import { mergePayChannel, parsePayChannel, payChannelsOf, setPayChannel } from './payChannels.ts';

const PORT = Number(process.env.PORT || 3001);
const app = express();
const ocrLimit = rateLimit(30, 10 * 60_000, 'สแกนถี่ไปนิด รอสักพักแล้วลองใหม่นะ');
const linkLimit = rateLimit(120, 10 * 60_000, 'ลองถี่ไปนิด รอสักพักแล้วลองใหม่นะ');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

// Cloud Run and ngrok put the caller's address in X-Forwarded-For, one step in front of us.
app.set('trust proxy', 1);
app.use(cors());
// Before the body is read, so a flood of photos is turned away early.
app.post(['/api/ocr', '/api/ocr/base64'], ocrLimit);
const jsonSmall = express.json({ limit: '5mb' });
const jsonLarge = express.json({ limit: '25mb' });
// Receipt photos from the mobile app arrive as base64 JSON (bigger than normal requests).
app.use((req, res, next) => (req.path === '/api/ocr/base64' ? jsonLarge(req, res, next) : jsonSmall(req, res, next)));

app.get('/api/health', (_req, res) => {
  ok(res, { ok: true, version: APP_VERSION, built: APP_BUILT });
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

// ── Stars and comments for นังหนู (see feedback.ts) ─────────────────
app.post('/api/feedback', requireUser, async (req, res, next) => {
  try {
    const input = parseFeedback(req.body);
    if (typeof input === 'string') return fail(res, 400, API_CODE.BAD_REQUEST, input);
    if (input.billId) {
      // Only someone in the bill can rate it.
      const bill = await getBill(input.billId);
      if (!bill || !can(adopt(bill, req.userId!), req.userId!, 'bill', 'view')) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
    }
    ok(res, await saveFeedback(req.userId!, input));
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
      try {
        grid = (await xlsxToGrid(req.file.buffer)).grid;
      } catch (err) {
        console.error(err);
        return fail(res, 400, API_CODE.INVALID_FILE, 'เปิดไฟล์นี้ไม่ได้ ไฟล์อาจเสียหรือไม่มีชีต');
      }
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
app.post('/api/session', (req, res) => {
  ok(res, req.get('x-khotan-web') ? webSession(req, res) : issueSession());
});

/** Who am I: the session's user id and the name they gave themselves (null until set). */
app.get('/api/me', requireUser, async (req, res, next) => {
  try {
    ok(res, { userId: req.userId!, name: await getName(req.userId!), account: await profileOf(req.userId!) });
  } catch (err) {
    next(err);
  }
});

// ── Sign-in (LINE / Google / Apple) — see accounts.ts ─────────────────
app.get('/api/auth/providers', (_req, res) => {
  ok(res, enabledProviders());
});

/** Device asks for the provider's sign-in page. The browser comes back through /auth/:provider/callback. */
app.post('/api/auth/start', requireUser, (req, res) => {
  const { provider, returnUrl } = (req.body ?? {}) as { provider?: unknown; returnUrl?: unknown };
  if (provider !== 'line' && provider !== 'google') return fail(res, 400, API_CODE.BAD_REQUEST, 'ไม่รู้จักช่องทางนี้');
  if (typeof returnUrl !== 'string' || !isAppReturnUrl(returnUrl)) return fail(res, 400, API_CODE.BAD_REQUEST, 'ที่อยู่กลับเข้าแอปไม่ถูกต้อง');
  const url = startUrl(provider, req.userId!, returnUrl);
  if (!url) return fail(res, 400, API_CODE.BAD_REQUEST, 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าการเข้าสู่ระบบช่องทางนี้');
  ok(res, { url });
});

app.get('/auth/:provider/callback', async (req, res) => {
  const provider = String(req.params.provider);
  if (provider !== 'line' && provider !== 'google') return errorPage(res, 404);
  try {
    res.redirect(302, await handleCallback(provider, req.query as Record<string, unknown>));
  } catch (err) {
    // 'unknown state' = ลิงก์หมดอายุหรือไม่ใช่ของเรา นอกนั้นคือ LINE/Google หรือเซิร์ฟเวอร์เรามีปัญหา
    const expired = err instanceof Error && err.message === 'unknown state';
    if (!expired) console.error(err);
    errorPage(res, expired ? 400 : 500);
  }
});

/** Link the identity to an account, move the device's bills into it, and hand back the account's token. */
async function finishSignIn(identity: Identity, req: Request, res: Response) {
  const device = req.userId!;
  const { userId, mergeFrom } = await signIn(identity, device);
  if (mergeFrom) {
    await mergeUser(mergeFrom, userId);
    await mergeName(mergeFrom, userId);
    await mergePayChannel(mergeFrom, userId);
  }
  let name = await getName(userId);
  const fromProvider = cleanName(identity.name);
  if (!name && fromProvider) {
    await setName(userId, fromProvider);
    name = fromProvider;
  }
  ok(res, { ...sessionFor(userId), name, account: await profileOf(userId) });
}

app.post('/api/auth/finish', requireUser, async (req, res, next) => {
  try {
    const code = (req.body as { code?: unknown })?.code;
    const identity = typeof code === 'string' ? redeemCode(code, req.userId!) : null;
    if (!identity) return fail(res, 400, API_CODE.BAD_REQUEST, 'การเข้าสู่ระบบหมดเวลา ลองใหม่อีกครั้ง');
    await finishSignIn(identity, req, res);
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/apple', requireUser, async (req, res, next) => {
  try {
    const { identityToken, name } = (req.body ?? {}) as { identityToken?: unknown; name?: unknown };
    if (typeof identityToken !== 'string' || identityToken.length > 5000) return fail(res, 400, API_CODE.BAD_REQUEST, 'ไม่มีข้อมูลจาก Apple');
    const identity = await verifyAppleToken(identityToken, cleanName(name));
    if (!identity) return fail(res, 401, API_CODE.UNAUTHORIZED, 'Apple ยืนยันตัวตนไม่ผ่าน ลองใหม่อีกครั้ง');
    await finishSignIn(identity, req, res);
  } catch (err) {
    next(err);
  }
});

app.put('/api/me', requireUser, async (req, res, next) => {
  try {
    const name = cleanName((req.body as { name?: unknown })?.name);
    if (!name) return fail(res, 400, API_CODE.BAD_REQUEST, `ชื่อต้องมี 1 ถึง ${NAME_MAX} ตัวอักษร`);
    await setName(req.userId!, name);
    ok(res, { userId: req.userId!, name });
  } catch (err) {
    next(err);
  }
});

/** My channel for receiving money (PromptPay or bank QR text). null removes it. See payChannels.ts. */
app.put('/api/me/pay-channel', requireUser, async (req, res, next) => {
  try {
    const body = (req.body ?? {}) as { channel?: unknown };
    if (!('channel' in body)) return fail(res, 400, API_CODE.BAD_REQUEST, 'ต้องส่ง channel (หรือ null เพื่อลบ)');
    const ch = parsePayChannel(body.channel);
    if (typeof ch === 'string') return fail(res, 400, API_CODE.BAD_REQUEST, ch);
    await setPayChannel(req.userId!, ch);
    ok(res, { channel: ch });
  } catch (err) {
    next(err);
  }
});

/** Ask to join with a 6-letter invite code. Same rules as /api/bills/:id/join: nothing of the bill until approved. */
app.post('/api/join/:code', requireUser, async (req, res, next) => {
  try {
    const billId = await billForCode(String(req.params.code));
    if (!billId) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบรหัสนี้ ลองเช็กตัวอักษรอีกที');
    await joinBill(billId, req, res);
  } catch (err) {
    next(err);
  }
});

/** What a friend sees before joining with a link: which bill, and the names still free. */
app.get('/api/link/:key', linkLimit, requireUser, async (req, res, next) => {
  try {
    const billId = await billForKey(String(req.params.key));
    const bill = billId ? await getBill(billId) : null;
    if (!bill) return fail(res, 404, API_CODE.NOT_FOUND, 'ลิงก์นี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากเจ้าของบิลนะ');
    const role = roleOf(bill, req.userId!);
    ok(res, { billId: bill.id, title: bill.title || bill.restaurant, people: bill.people.length, names: freeNames(bill), member: !!role && role !== 'pending', name: await getName(req.userId!) });
  } catch (err) {
    next(err);
  }
});

/** Join with a link: a name is all it takes. The owner chose who to send the link to, so nobody has to approve. */
app.post('/api/link/:key', linkLimit, requireUser, async (req, res, next) => {
  try {
    const name = cleanName((req.body as { name?: unknown })?.name);
    if (!name) return fail(res, 400, API_CODE.BAD_REQUEST, `ใส่ชื่อก่อนนะ ไม่เกิน ${NAME_MAX} ตัวอักษร`);
    const billId = await billForKey(String(req.params.key));
    let taken = '';
    const bill = billId
      ? await changeBill(billId, (now) => {
          const r = admit(now, req.userId!, name);
          if (typeof r !== 'string') return r;
          taken = r;
          return null;
        })
      : null;
    if (taken) return fail(res, 400, API_CODE.BAD_REQUEST, taken);
    if (!bill) return fail(res, 404, API_CODE.NOT_FOUND, 'ลิงก์นี้ใช้ไม่ได้แล้ว ขอลิงก์ใหม่จากเจ้าของบิลนะ');
    await setName(req.userId!, name);
    ok(res, { billId: bill.id, ...withPerms(bill, req.userId!) });
  } catch (err) {
    next(err);
  }
});

// ── Saved bills (permissions are decided here only — see shared/src/permissions.ts) ──
/** Bills saved before permissions existed have no owner: the first user to open one becomes its owner. */
const adopt = (bill: Bill, userId: string): Bill => (bill.ownerId ? bill : authorizeChange(null, bill, userId).bill);
const withPerms = (bill: Bill, userId: string) => ({ bill, permissions: permissionsFor(bill, userId) });
const forbidden = (res: Response, violations: Violation[]) =>
  fail(res, 403, API_CODE.FORBIDDEN, violations[0]?.message ?? 'ไม่มีสิทธิ์', { violations });

/** No such bill: say whether it was deleted (the app then removes its copy) or never existed. */
async function noBill(res: Response, id: string) {
  if (await wasDeleted(id)) return fail(res, 404, API_CODE.BILL_DELETED, 'บิลนี้ถูกลบไปแล้ว');
  fail(res, 404, API_CODE.NOT_FOUND, 'ลิงก์อาจไม่ครบ ถ้าเพื่อนส่งรหัสมา ใส่รหัสเพื่อขอเข้าบิลได้');
}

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
    if (!stored) return await noBill(res, req.params.id);
    const bill = adopt(stored, req.userId!);
    if (bill !== stored) await saveBill(bill);
    if (!roleOf(bill, req.userId!)) return fail(res, 403, API_CODE.NOT_MEMBER, 'คุณยังไม่ได้อยู่ในบิลนี้ หรือเจ้าของไม่ได้รับคำขอ ใส่รหัสเพื่อขอเข้าใหม่ได้');
    if (!can(bill, req.userId!, 'bill', 'view')) return fail(res, 403, API_CODE.PENDING_APPROVAL, 'รอเจ้าของบิลอนุมัติก่อนนะ');
    ok(res, withPerms(bill, req.userId!));
  } catch (err) {
    next(err);
  }
});

/** Create or update. The client sends the whole bill; the server checks every change against the matrix. */
app.put('/api/bills/:id', async (req, res, next) => {
  try {
    // base: the bill as this phone last got it from here. With it, only what the phone changed is taken (mergeBill).
    const { base, ...next_ } = req.body as Bill & { base?: Bill };
    const errors = validateBill(next_);
    if (errors.length) return fail(res, 400, API_CODE.INVALID_BILL, 'ข้อมูลบิลไม่ถูกต้อง', { details: errors });
    if (next_.id !== req.params.id) return fail(res, 400, API_CODE.BAD_REQUEST, 'id ไม่ตรงกัน');
    const stored = await getBill(next_.id);
    if (!stored && (await wasDeleted(next_.id))) return await noBill(res, next_.id);
    const known = base && base.id === next_.id && !validateBill(base).length ? base : null;
    let denied: Violation[] = [];
    const check = (now: Bill | null) => {
      const { bill, violations } = authorizeChange(now && adopt(now, req.userId!), now && known ? mergeBill(known, next_, now) : next_, req.userId!);
      denied = violations;
      return violations.length ? null : bill;
    };
    // An existing bill is checked against, and saved over, the same copy: a friend may be joining right now.
    const fresh = stored ? null : check(null);
    const saved = stored ? await changeBill(next_.id, check) : fresh && (await saveBill(fresh));
    if (denied.length) return forbidden(res, denied);
    if (!saved) return await noBill(res, next_.id); // deleted in the meantime
    ok(res, withPerms(saved, req.userId!));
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
    await forgetBill(bill.id);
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
async function joinBill(billId: string, req: Request, res: Response) {
  const stored = await getBill(billId);
  if (!stored) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
  const bill = adopt(stored, req.userId!);
  const role = roleOf(bill, req.userId!);
  if (role && role !== 'pending') return ok(res, { status: 'member', billId, ...withPerms(bill, req.userId!) });
  if (!role) await changeBill(billId, (now) => (roleOf(now, req.userId!) ? null : { ...adopt(now, req.userId!), members: { ...(now.members ?? {}), [req.userId!]: 'pending' as const } }));
  // Nothing of the bill goes back until the owner approves (the id is what they asked to join).
  ok(res, { status: 'pending', billId }, { status: 202, code: API_CODE.JOIN_PENDING, message: 'ส่งคำขอแล้ว รอเจ้าของบิลอนุมัติ' });
}

app.post('/api/bills/:id/join', async (req, res, next) => {
  try {
    await joinBill(String(req.params.id), req, res);
  } catch (err) {
    next(err);
  }
});

/** Owner only: the 6-letter code friends type to ask to join. */
app.post('/api/bills/:id/invite', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
    const bill = adopt(stored, req.userId!);
    if (!can(bill, req.userId!, 'member', 'edit')) return forbidden(res, [{ object: 'member', action: 'edit', message: 'ชวนเพื่อนเข้าบิลได้เฉพาะเจ้าของบิล' }]);
    if (bill !== stored) await saveBill(bill);
    const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    // openExternalBrowser: LINE opens Safari / Chrome instead of its own browser, where the friend's place is kept
    ok(res, { code: await inviteCode(bill.id), link: `${base}/j/${await linkKey(bill.id)}?openExternalBrowser=1` });
  } catch (err) {
    next(err);
  }
});

/** Who is in the room, with names. The owner also sees who is waiting; others see approved members only. */
app.get('/api/bills/:id/members', async (req, res, next) => {
  try {
    const stored = await getBill(req.params.id);
    if (!stored) return fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบบิล');
    const bill = adopt(stored, req.userId!);
    if (!can(bill, req.userId!, 'bill', 'view')) return fail(res, 403, API_CODE.NOT_MEMBER, 'คุณไม่ได้อยู่ในบิลนี้');
    const owner = can(bill, req.userId!, 'member', 'edit');
    const entries: [string, string][] = [[bill.ownerId ?? req.userId!, 'owner'], ...Object.entries(bill.members ?? {})];
    const shown = entries.filter(([, role]) => owner || role !== 'pending');
    const names = await namesOf(shown.map(([id]) => id));
    // people in the bill see each other's channel, so the app knows who can be the payer and whose QR to send
    const channels = await payChannelsOf(shown.filter(([, role]) => role !== 'pending').map(([id]) => id));
    ok(
      res,
      shown.map(([userId, role]) => ({ userId, role, name: names[userId], me: userId === req.userId, payChannel: channels[userId] ?? null })),
    );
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
    let denied: Violation[] = [];
    let removed = false;
    const saved = await changeBill(stored.id, (now) => {
      const { bill, violations } = setMemberRole(adopt(now, req.userId!), req.userId!, req.params.userId, role);
      denied = violations;
      removed = role === null && now.members?.[req.params.userId] === 'editor';
      return violations.length ? null : bill;
    });
    if (denied.length) return forbidden(res, denied);
    if (!saved) return await noBill(res, stored.id);
    // Taken out of the bill: the link they came in with stops working too.
    if (removed) await forgetBill(saved.id);
    ok(res, withPerms(saved, req.userId!));
  } catch (err) {
    next(err);
  }
});

// Unknown API path: same JSON shape as every other reply
app.use('/api', (_req, res) => fail(res, 404, API_CODE.NOT_FOUND, 'ไม่พบสิ่งที่ขอ'));

// ── Static client (production) ───────────────────────────────────────
// The phone app as a web page (mobile/, built by scripts/build-web.mjs), for friends who open an invite link.
const appDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../mobile/dist');
app.get('/j/:key', (req, res) => {
  const key = String(req.params.key);
  if (!KEY_RE.test(key)) return errorPage(res, 404);
  res.setHeader('Cache-Control', 'no-store');
  res.type('html').send(linkPage(key, `${req.protocol}://${req.get('host')}`));
});
if (existsSync(path.join(appDist, 'index.html'))) {
  // File names under _expo and assets carry a hash; index.html must always be the newest.
  app.use('/app', express.static(appDist, { index: false, setHeaders: (res, file) => /[\\/](_expo|assets)[\\/]/.test(file) && res.setHeader('Cache-Control', 'public, max-age=31536000, immutable') }));
  app.get(/^\/app(\/.*)?$/, (req, res) => {
    if (/\.[a-z0-9]{2,5}$/i.test(req.path)) return errorPage(res, 404);
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(appDist, 'index.html'));
  });
}

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  const e = err as { code?: string; type?: string; status?: number };
  if (e?.code === 'LIMIT_FILE_SIZE' || e?.type === 'entity.too.large') return fail(res, 413, API_CODE.TOO_LARGE, 'ไฟล์หรือรูปใหญ่เกินไป');
  if (e?.type === 'entity.parse.failed') return fail(res, 400, API_CODE.BAD_REQUEST, 'JSON ไม่ถูกต้อง');
  if (e?.status && e.status >= 400 && e.status < 500) {
    return req.path.startsWith('/api') ? fail(res, 400, API_CODE.BAD_REQUEST, 'ข้อมูลที่ส่งมาไม่ถูกต้อง') : errorPage(res, 400);
  }
  // the real error stays in the log: it can hold SQL or file paths
  if (!req.path.startsWith('/api')) return errorPage(res, 500);
  fail(res, 500, API_CODE.SERVER_ERROR, 'เซิร์ฟเวอร์มีปัญหา รอสักครู่แล้วลองใหม่');
});

// The database first: no request is served before the tables exist and the old JSON files are in.
try {
  await requireSchema();
  await importJsonIfFirstRun();
} catch (err) {
  console.error(`\n[db] ต่อฐานข้อมูลไม่ได้: ${describeDbError(err)}\n`);
  process.exit(1);
}

const server = app.listen(PORT, () => {
  console.log(`API ready on http://localhost:${PORT}  เวอร์ชัน ${APP_VERSION} (${APP_BUILT})`);
  void ocrStatus().then((s) => console.log(`OCR: ${s}`));
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    server.close();
    await shutdownOcr();
    await closeDb();
    process.exit(0);
  });
}
