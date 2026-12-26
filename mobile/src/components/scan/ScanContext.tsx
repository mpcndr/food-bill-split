/**
 * หน้าสแกนใบเสร็จ: ถ่ายหรือเลือกรูป -> ตัดขอบ -> อ่าน -> ตรวจแล้วเอาเข้าบิล
 * สถานะและการทำงานทั้งหมดอยู่ที่นี่ แต่ละขั้นบนจอเรียก useScan() เอง
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { addParsedReceipt, mergeSections, parseNumber, parseReceiptText, receiptCheck, type ParsedItem, type ParsedReceipt, type Seam } from '@bill/shared';
import { Alert } from '../../alert';
import { ocrFeedback, ocrReceipt } from '../../api';
import { useOpenBill } from '../../bill/useOpenBill';
import { newDraftId, readPhoto, savePhoto } from '../../drafts';
import { notAllowed, useStore } from '../../store';
import type { Captured } from '../ReceiptCamera';
import type { Picked } from '../ReceiptCropper';

export type ScanStep = 'pick' | 'camera' | 'crop' | 'reading' | 'review';
/** Each row gets a stable key so deleting one row never shifts another row's inputs. */
export type ScanRow = ParsedItem & { key: string; priceText: string; learned?: boolean; /** long bill: which picture (1-based) */ section?: number };
type Review = Omit<ParsedReceipt, 'items'> & { items: ScanRow[] };
let rowSeq = 0;
/** ocrName: what OCR read before anyone (or the learned memory) changed it, sent back as feedback. */
const toRow = (it: ParsedItem): ScanRow => ({ ...it, learned: (it as Partial<ScanRow>).learned ?? (!!it.ocrName && it.ocrName !== it.name), ocrName: it.ocrName ?? it.name, key: `r${++rowSeq}`, priceText: it.lineTotal === null ? '' : String(it.lineTotal) });

const blankItem = (over: Partial<ParsedItem>): ParsedItem => ({ code: '', name: '', note: '', qty: null, unitPrice: null, lineTotal: null, discount: null, options: [], confidence: null, uncertain: ['name', 'qty', 'lineTotal'], raw: '', ...over });

function useScanValue() {
  const { draft: draftParam, from } = useLocalSearchParams<{ draft?: string; from?: string }>();
  const { bill, update, perms } = useOpenBill();
  const store = useStore();
  const [step, setStep] = useState<ScanStep>('pick');
  const [uri, setUri] = useState<string | null>(null);
  const [parsed, setParsed] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  /** รูปล่าสุด เก็บไว้เผื่อกด "เก็บไว้ก่อน" */
  const shot = useRef<Captured | null>(null);
  /** ร่างที่กำลังเปิดอยู่ (เปิดจากหน้าบิล หรือเพิ่งเก็บ) */
  const draftId = useRef<string | null>(draftParam ?? null);
  /** เลิกรอผลอ่าน (กดเก็บไว้ก่อนระหว่างอ่าน) */
  const readSeq = useRef(0);
  /** id of the server's read of this photo, for feedback */
  const scanId = useRef<string | null>(null);
  /** บิลยาว: จำนวนรูปที่อ่านแล้ว รอยต่อระหว่างรูป และกำลังถ่ายช่วงต่อไปอยู่ไหม */
  const [sections, setSections] = useState(0);
  const [seams, setSeams] = useState<Seam[]>([]);
  const [trimmed, setTrimmed] = useState(0);
  const appending = useRef(false);

  const read = async (s: Captured) => {
    shot.current = s;
    setUri(s.uri);
    setError(null);
    setStep('reading');
    const seq = ++readSeq.current;
    try {
      const { parsed: r, scanId: sid } = await ocrReceipt(s.base64, 'image/jpeg');
      if (seq !== readSeq.current) return;
      scanId.current = sid;
      if (appending.current && parsed) {
        // long bill: join this picture under what we have, trim the lines both pictures share
        appending.current = false;
        const base: ParsedReceipt = { ...parsed, items: parsed.items.map(({ key: _k, priceText: _p, learned: _l, section: _s, ...it }) => it) };
        const m = mergeSections([base, r]);
        const n = sections + 1;
        const rows = m.receipt.items.map((it, i) => (i < parsed.items.length ? parsed.items[i] : { ...toRow(it), section: n }));
        setSeams((x) => [...x, { ...m.seams[0], after: n - 2 }]);
        setTrimmed((t) => t + m.trimmed);
        setSections(n);
        setParsed({ ...m.receipt, warnings: r.warnings.filter((w) => !w.includes('อ่านรายการไม่พบ')), items: rows });
      } else {
        setSections(1);
        setSeams([]);
        setTrimmed(0);
        setParsed({ ...r, items: r.items.map((it) => ({ ...toRow(it), section: 1 })) });
      }
      setStep('review');
    } catch (e) {
      if (seq !== readSeq.current) return;
      const msg = e instanceof Error ? e.message : String(e);
      if (appending.current && parsed) {
        // keep what we have; only this part failed
        appending.current = false;
        setStep('review');
        Alert.alert('อ่านช่วงนี้ไม่ได้', `${msg}\nรายการเดิมยังอยู่ ลองถ่ายช่วงนี้ใหม่ได้`);
        return;
      }
      setError(msg);
      setStep('pick');
    }
  };

  // เปิดร่างที่ถ่ายเก็บไว้: อ่านแล้วไปหน้าตรวจเลย ยังไม่อ่านก็อ่านจากรูปในเครื่อง
  useEffect(() => {
    const d = draftParam ? store.drafts[draftParam] : undefined;
    if (!d) return;
    setUri(d.photo);
    scanId.current = d.scanId ?? null;
    if (d.review) {
      const rows = d.review.items.map(toRow);
      setParsed({ ...d.review, items: rows });
      setSections(Math.max(1, ...rows.map((r) => r.section ?? 1)));
      setStep('review');
      return;
    }
    readPhoto(d.photo)
      .then((base64) => read({ uri: d.photo, base64 }))
      .catch(() => setError('เปิดรูปที่เก็บไว้ไม่ได้'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open once
  }, [draftParam]);

  /** เก็บรูป (และผลที่อ่าน/แก้ไว้ ถ้ามี) ไว้ก่อน แล้วกลับหน้าบิล */
  const keepForLater = () => {
    const existing = draftId.current ? store.drafts[draftId.current] : undefined;
    if (!existing && !shot.current) return;
    readSeq.current++; // stop waiting for the reader
    const did = existing?.id ?? newDraftId();
    const photo = existing?.photo ?? savePhoto(did, shot.current!.base64);
    const review: ParsedReceipt | null = parsed
      ? { ...parsed, items: parsed.items.map(({ key: _k, priceText: _p, ...it }) => it) }
      : (existing?.review ?? null);
    store.saveDraft({ id: did, billId: bill.id, createdAt: existing?.createdAt ?? Date.now(), photo, review, scanId: scanId.current ?? existing?.scanId ?? null });
    draftId.current = did;
    router.back();
  };

  /** From the photo library: no guide frame, so the user frames the receipt on the crop screen. */
  const pickLibrary = async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setStep('pick');
      return setError('ต้องอนุญาตให้เข้าคลังรูปก่อนน้า');
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if ((res.canceled || !res.assets?.length) && Platform.OS === 'web' && appending.current && parsed) {
      appending.current = false;
      return setStep('review');
    }
    if (res.canceled || !res.assets?.length) return setStep((s) => (s === 'camera' ? 'camera' : 'pick'));
    const a = res.assets[0];
    setPicked({ uri: a.uri, width: a.width, height: a.height });
    setStep('crop');
  };

  // started from "เลือกรูปจากคลัง" on the start sheet: open the library right away, once
  useEffect(() => {
    if (from === 'library' && !draftParam) void pickLibrary();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);

  /** เว็บ: ให้มือถือถามเองว่าจะถ่ายหรือเลือกรูป กล้องของแอปใช้ในเบราว์เซอร์ไม่ได้ดีเท่า */
  const shoot = () => (Platform.OS === 'web' ? void pickLibrary() : setStep('camera'));

  /** long bill: shoot the next part, it joins under what we already have */
  const nextSection = () => {
    appending.current = true;
    setError(null);
    shoot();
  };

  const patchItem = (key: string, p: Partial<ScanRow>, field?: ParsedItem['uncertain'][number]) =>
    setParsed((r) => r && { ...r, items: r.items.map((it) => (it.key === key ? { ...it, ...p, uncertain: field ? it.uncertain.filter((f) => f !== field) : it.uncertain } : it)) });
  const removeItem = (key: string) => setParsed((r) => r && { ...r, items: r.items.filter((it) => it.key !== key) });

  const confirm = () => {
    if (!parsed) return;
    if (!perms?.create.item || !perms.create.receipt) return notAllowed(perms, 'addItem');
    const items: ParsedItem[] = parsed.items.map(({ key: _k, priceText: _p, learned: _l, ...it }) => it);
    update((b) => addParsedReceipt(b, { ...parsed, items }));
    // teach OCR: what it read vs what the person kept (rows added by hand have no OCR text)
    const taught = items
      .filter((it) => it.ocrName && it.name.trim())
      .map((it) => ({ ocrName: it.ocrName!, name: it.name.trim(), qty: it.qty, lineTotal: it.lineTotal }));
    if (taught.length) void ocrFeedback(scanId.current, taught);
    if (draftId.current) store.removeDraft(draftId.current);
    router.back();
  };

  /** Turn an unread line into an item: reuse the parser when it has a price, otherwise keep the text for the user to price. */
  const addFromLine = (line: string) =>
    setParsed((r) => {
      if (!r) return r;
      const one = parseReceiptText(line).items[0];
      const name = line.replace(/[\d.,\s|]+$/, '').trim() || line.trim();
      const item: ParsedItem = one
        ? { ...one, uncertain: [...new Set([...one.uncertain, 'name' as const])] }
        : blankItem({ name, uncertain: ['name', 'lineTotal'], raw: line });
      return { ...r, items: [...r.items, toRow(item)], unparsed: r.unparsed.filter((l) => l !== line) };
    });

  const addBlank = () => setParsed((r) => r && { ...r, items: [...r.items, toRow(blankItem({}))] });

  /** รูปที่หนูคิดว่าไม่ใช่ใบเสร็จ แต่คนใช้ยืนยันว่าใช่ */
  const readAnyway = () =>
    setParsed((r) => {
      if (!r) return r;
      const again = parseReceiptText(r.unparsed.join('\n'), { force: true });
      return { ...again, items: again.items.map(toRow) };
    });

  /** ถ่ายใบเสร็จใหม่จากหน้าตรวจ */
  const reshoot = () => {
    setError(null);
    shoot();
  };
  const backToPick = () => {
    appending.current = false;
    setStep('pick');
  };
  /** เลิกตัดขอบ: ถ้ากำลังต่อบิลยาวอยู่ รูปถัดไปยังต่อท้ายของเดิม */
  const cancelCrop = () => setStep('pick');
  const cancelCamera = () => {
    if (!appending.current || !parsed) return setStep('pick');
    appending.current = false;
    setStep('review');
  };
  /** กำลังถ่ายช่วงต่อไปของบิลยาว: บรรทัดท้าย ๆ ที่ต้องให้ติดมาในรูป */
  const overlapRows = appending.current && parsed ? parsed.items.slice(-3) : null;

  return {
    step,
    uri,
    error,
    picked,
    parsed,
    sections,
    seams,
    trimmed,
    overlapRows,
    /** มีรูปหรือร่างให้เก็บไว้ก่อนไหม */
    canKeep: !!(shot.current || draftId.current),
    /** Same arithmetic as the parser: item discounts, service, VAT and rounding all accounted for. */
    check: parsed ? receiptCheck(parsed) : null,
    /** รายการที่อ่านไม่ชัด */
    unclear: parsed ? parsed.items.filter((i) => i.uncertain.length || i.lineTotal === null).length : 0,
    read,
    retry: shot.current ? () => void read(shot.current!) : null,
    reading: step === 'reading',
    pickLibrary,
    reshoot,
    nextSection,
    keepForLater,
    backToPick,
    cancelCrop,
    cancelCamera,
    patchItem,
    typeQty: (key: string, text: string) => patchItem(key, { qty: Number(text.replace(/\D/g, '')) || null }, 'qty'),
    typePrice: (key: string, text: string) => patchItem(key, { priceText: text, lineTotal: parseNumber(text) }, 'lineTotal'),
    removeItem,
    addFromLine,
    addBlank,
    readAnyway,
    confirm,
  };
}

const Ctx = createContext<ReturnType<typeof useScanValue> | null>(null);

export function ScanProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useScanValue()}>{children}</Ctx.Provider>;
}

export function useScan() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useScan must be used inside <ScanProvider>');
  return v;
}

/** ผลที่อ่านได้ ใช้เฉพาะในขั้นตรวจ (ScanReview เช็กแล้วว่ามี) */
export function useParsed(): Review {
  const { parsed } = useScan();
  if (!parsed) throw new Error('useParsed: nothing read yet');
  return parsed;
}
