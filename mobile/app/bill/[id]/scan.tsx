import { useEffect, useRef, useState, Fragment } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '../../../src/alert';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Archive, Camera, Image as ImageIcon, Plus, RotateCcw, ScanLine, Trash2 } from 'lucide-react-native';
import { addParsedReceipt, currencyInfo, mergeSections, parseNumber, parseReceiptText, receiptCheck, reviewWarnings, type ParsedItem, type ParsedReceipt, type Seam } from '@bill/shared';
import { notAllowed, useBill, useStore } from '../../../src/store';
import { newDraftId, readPhoto, savePhoto } from '../../../src/drafts';
import { ocrFeedback, ocrReceipt } from '../../../src/api';
import { Button, Card, Header, IconButton, T } from '../../../src/components/ui';
import { Companion } from '../../../src/components/Companion';
import { ReceiptCamera, type Captured } from '../../../src/components/ReceiptCamera';
import { CurrencyField } from '../../../src/components/CurrencyField';
import { FEATURES } from '../../../src/features';
import { ReceiptCropper, type Picked } from '../../../src/components/ReceiptCropper';
import { C, fmt, R, shadow } from '../../../src/theme';
import { FONT, INPUT_FONT } from '../../../src/fonts';

type Step = 'pick' | 'camera' | 'crop' | 'reading' | 'review';
/** Each row gets a stable key so deleting one row never shifts another row's inputs. */
type Row = ParsedItem & { key: string; priceText: string; learned?: boolean; /** long bill: which picture (1-based) */ section?: number };
type Review = Omit<ParsedReceipt, 'items'> & { items: Row[] };
let rowSeq = 0;
/** ocrName: what OCR read before anyone (or the learned memory) changed it, sent back as feedback. */
const toRow = (it: ParsedItem): Row => ({ ...it, learned: (it as Partial<Row>).learned ?? (!!it.ocrName && it.ocrName !== it.name), ocrName: it.ocrName ?? it.name, key: `r${++rowSeq}`, priceText: it.lineTotal === null ? '' : String(it.lineTotal) });

export default function ScanScreen() {
  const { id, draft: draftParam, from } = useLocalSearchParams<{ id: string; draft?: string; from?: string }>();
  const { bill, update, perms } = useBill(id);
  const store = useStore();
  const [step, setStep] = useState<Step>('pick');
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
      setParsed({ ...d.review, items: d.review.items.map(toRow) });
      setStep('review');
      return;
    }
    readPhoto(d.photo)
      .then((base64) => read({ uri: d.photo, base64 }))
      .catch(() => setError('เปิดรูปที่เก็บไว้ไม่ได้'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open once
  }, [draftParam]);

  // started from "เลือกรูปจากคลัง" on the start sheet: open the library right away, once
  const pickLibraryRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (from === 'library' && !draftParam) void pickLibraryRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);

  if (!bill) return null;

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
  pickLibraryRef.current = pickLibrary;

  /** เว็บ: ให้มือถือถามเองว่าจะถ่ายหรือเลือกรูป กล้องของแอปใช้ในเบราว์เซอร์ไม่ได้ดีเท่า */
  const shoot = () => (Platform.OS === 'web' ? void pickLibrary() : setStep('camera'));

  /** long bill: shoot the next part, it joins under what we already have */
  const nextSection = () => {
    appending.current = true;
    setError(null);
    shoot();
  };

  const patchItem = (key: string, p: Partial<Row>, field?: ParsedItem['uncertain'][number]) =>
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
        : { code: '', name, note: '', qty: null, unitPrice: null, lineTotal: null, discount: null, options: [], confidence: null, uncertain: ['name', 'lineTotal'], raw: line };
      return { ...r, items: [...r.items, toRow(item)], unparsed: r.unparsed.filter((l) => l !== line) };
    });

  // Same arithmetic as the parser: item discounts, service, VAT and rounding all accounted for.
  const check = parsed ? receiptCheck(parsed) : null;
  const itemsSum = check?.itemsNet ?? 0;
  const gap = check?.gap ?? null;

  const missing = parsed ? parsed.items.filter((i) => i.uncertain.length || i.lineTotal === null).length : 0;
  const say =
    step === 'reading'
      ? 'แป๊บนะ หนูกำลังอ่านใบเสร็จ~'
      : step === 'review'
        ? parsed?.notReceipt
          ? 'อันนี้ไม่ใช่ใบเสร็จนะ หนูไม่เอาเข้ารายการ ถ่ายใบเสร็จมาใหม่น้า'
          : parsed && parsed.items.length && parsed.total.value === null
            ? 'ยังไม่เจอยอดรวมเลย บิลยาวใช่ไหม ถ่ายช่วงต่อไปได้เลย~'
            : missing
              ? `มี ${missing} รายการที่หนูอ่านไม่ชัด (สีชมพู) ช่วยดูหน่อยน้า`
              : sections > 1 && gap !== null && Math.abs(gap) < 0.01
                ? `ต่อครบ ${sections} ช่วงแล้ว ยอดตรงเป๊ะ!`
                : 'อ่านครบแล้ว! ดูอีกทีแล้วกดใช้ได้เลย'
        : error
          ? `อ่านไม่ได้: ${error}`
          : 'วางใบเสร็จบนพื้นเรียบ แสงพอ ไม่เอียงนะคะ';
  const sayNow = step === 'reading' ? 'แป๊บนะ หนูกำลังอ่าน~ ไม่อยากรอก็กดเก็บไว้ก่อนได้น้า' : say;

  if (step === 'crop' && picked) {
    return <ReceiptCropper photo={picked} onDone={read} onCancel={() => setStep('pick')} />;
  }
  if (step === 'camera') {
    const overlap = appending.current && parsed ? parsed.items.slice(-3).map((i) => `${i.name}  ${i.lineTotal === null ? '' : fmt(i.lineTotal)}`) : null;
    return (
      <ReceiptCamera
        onCapture={read}
        onLibrary={pickLibrary}
        onCancel={() => {
          if (appending.current && parsed) {
            appending.current = false;
            return setStep('review');
          }
          setStep('pick');
        }}
        section={overlap ? { n: sections + 1, overlap } : undefined}
      />
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={step === 'review' && parsed ? (parsed.notReceipt ? 'ไม่ใช่ใบเสร็จ' : `อ่านได้ ${parsed.items.length} รายการ`) : 'สแกนใบเสร็จ'} />
      {step !== 'review' ? (
        <View style={{ flex: 1, padding: 16, gap: 14 }}>
          <View style={{ flex: 1, borderRadius: R.xl, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%', opacity: step === 'reading' ? 0.5 : 1 }} resizeMode="contain" /> : <Camera size={56} color={C.dim} />}
            {step === 'reading' && <ActivityIndicator size="large" color={C.accent} style={{ position: 'absolute' }} />}
          </View>
          {(step === 'reading' || (error && (shot.current || draftId.current))) && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {error && shot.current ? (
                <Button kind="secondary" style={{ flex: 1 }} label="อ่านอีกครั้ง" icon={<RotateCcw size={20} />} onPress={() => read(shot.current!)} />
              ) : null}
              <Button kind="ink" style={{ flex: 1 }} label="เก็บไว้ก่อน" icon={<Archive size={20} />} onPress={keepForLater} />
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 90 }}>
            <Button style={{ flex: 1 }} label="ถ่ายรูป" icon={<Camera size={20} color={C.ink} />} disabled={step === 'reading'} onPress={() => { setError(null); shoot(); }} />
            <Button kind="secondary" style={{ flex: 1 }} label="คลังรูป" icon={<ImageIcon size={20} color={C.ink} />} disabled={step === 'reading'} onPress={pickLibrary} />
          </View>
        </View>
      ) : parsed ? (
        <>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200, gap: 10 }} keyboardShouldPersistTaps="handled">
            {FEATURES.foreignCurrency && !parsed.notReceipt && (parsed.currency || bill.currency) ? (
              <Card tone="soft" style={{ gap: 6 }}>
                {parsed.currency && parsed.currency !== (bill.currency?.code ?? 'THB') ? (
                  <T style={{ fontSize: 13, color: C.accentInk }}>
                    ใบนี้ดูเหมือนเป็นเงิน{currencyInfo(parsed.currency).name} ใช่ไหม
                  </T>
                ) : null}
                <CurrencyField value={bill.currency} onChange={(c) => update((b) => ({ ...b, currency: c }))} />
              </Card>
            ) : !FEATURES.foreignCurrency && !parsed.notReceipt && parsed.currency ? (
              <View style={{ backgroundColor: C.soft, borderRadius: R.md, padding: 10 }}>
                <T style={{ fontSize: 13 }}>ใบนี้ดูเหมือนเป็นเงิน{currencyInfo(parsed.currency).name} หนูหารตามตัวเลขในใบให้ ยังไม่แปลงเป็นบาทนะ</T>
              </View>
            ) : null}
            {!parsed.notReceipt && parsed.items.length > 0 && parsed.total.value === null ? (
              <Card tone="soft" style={{ gap: 8 }}>
                <T style={{ fontWeight: '600' }}>ยังไม่เจอยอดรวมท้ายบิล บิลน่าจะยาวต่ออีก</T>
                <T style={{ color: C.muted, fontSize: 13 }}>เลื่อนลงไปถ่ายช่วงต่อไป ให้ 2-3 บรรทัดสุดท้ายของรูปนี้ติดมาด้วย หนูจะต่อให้เองและตัดบรรทัดที่ซ้ำออก</T>
                <Button label={`ถ่ายช่วงที่ ${sections + 1}`} icon={<ScanLine size={20} color={C.onStrong} />} onPress={nextSection} />
              </Card>
            ) : null}
            {sections > 1 ? (
              <View style={{ backgroundColor: C.soft, borderRadius: R.md, padding: 10, gap: 4 }}>
                <T style={{ fontSize: 13 }}>
                  รวม {sections} ช่วง{trimmed ? ` ตัดบรรทัดที่ซ้ำตรงรอยต่อออก ${trimmed} บรรทัด` : ''}
                </T>
                {seams.map((x) =>
                  x.gap || x.thin ? (
                    <T key={x.after} style={{ fontSize: 13, color: C.accentInk }}>
                      {x.gap
                        ? `รอยต่อช่วง ${x.after + 1} กับ ${x.after + 2} ไม่มีบรรทัดทับกัน น่าจะมีรายการตกหล่นตรงนั้น ถ่ายช่วงนั้นใหม่ หรือเพิ่มรายการที่หายเอง`
                        : `รอยต่อช่วง ${x.after + 1} กับ ${x.after + 2} ทับกันแค่บรรทัดเดียว ดูว่าไม่ได้ตัดรายการที่สั่งซ้ำจริง`}
                    </T>
                  ) : null,
                )}
              </View>
            ) : null}
            {/* redone on every edit: a fixed price makes the 'doesn't add up' warning go away */}
            {reviewWarnings(parsed).map((w, i) => (
              <View key={`${i}-${w}`} style={{ backgroundColor: C.accentSoft, borderRadius: R.md, padding: 10 }}>
                <T style={{ color: C.accentInk, fontSize: 13 }}>{w}</T>
              </View>
            ))}
            {parsed.items.map((it) => {
              const u = new Set(it.uncertain);
              return (
                <Fragment key={it.key}>
                <View style={[{ backgroundColor: C.surface, borderRadius: R.md, padding: 10, flexDirection: 'row', gap: 8, alignItems: 'center' }, shadow]}>
                  <View style={{ flex: 1 }}>
                    {sections > 1 && it.section ? <T style={{ fontSize: 11, color: C.muted, paddingHorizontal: 6 }}>ช่วง {it.section}</T> : null}
                    <TextInput
                      value={it.name}
                      placeholder="อ่านชื่อไม่ออก ใส่ชื่อ"
                      placeholderTextColor={C.accentInk}
                      onChangeText={(t) => patchItem(it.key, { name: t, learned: false }, 'name')}
                      accessibilityLabel="ชื่อรายการ"
                      style={{ ...INPUT_FONT, color: C.ink, fontSize: 15, padding: 6, borderRadius: 8, backgroundColor: u.has('name') ? C.accentSoft : 'transparent' }}
                    />
                  </View>
                  <TextInput
                    value={it.priceText}
                    placeholder="?"
                    keyboardType="decimal-pad"
                    onChangeText={(t) => patchItem(it.key, { priceText: t, lineTotal: parseNumber(t) }, 'lineTotal')}
                    accessibilityLabel="ราคารวม"
                    style={{ ...INPUT_FONT, width: 90, textAlign: 'right', color: C.ink, fontSize: 15, padding: 6, borderRadius: 8, backgroundColor: u.has('lineTotal') || it.lineTotal === null ? C.accentSoft : C.soft }}
                  />
                  <IconButton label={`ลบ ${it.name || 'รายการนี้'}`} onPress={() => removeItem(it.key)} size={36} bg="transparent">
                    <Trash2 size={18} color={C.muted} />
                  </IconButton>
                  {it.discount ? (
                    <T style={{ position: 'absolute', right: 12, bottom: 0, fontSize: 11, color: C.muted }}>ลด {fmt(it.discount)}</T>
                  ) : null}
                </View>
                </Fragment>
              );
            })}
            <Button
              kind="dashed"
              label="เพิ่มรายการที่อ่านไม่เจอ"
              icon={<Plus size={18} color={C.ink} />}
              onPress={() =>
                setParsed({ ...parsed, items: [...parsed.items, toRow({ code: '', name: '', note: '', qty: null, unitPrice: null, lineTotal: null, discount: null, options: [], confidence: null, uncertain: ['name', 'qty', 'lineTotal'], raw: '' })] })
              }
            />
            <Button kind="dashed" label="ถ่ายใบนี้ใหม่" icon={<Camera size={18} />} onPress={() => { appending.current = false; setStep('pick'); }} />
            {gap !== null && (
              <View style={{ backgroundColor: Math.abs(gap) < 0.01 ? C.soft : C.accentSoft, borderRadius: R.md, padding: 10 }}>
                <T style={{ color: Math.abs(gap) < 0.01 ? C.ink : C.accentInk, fontSize: 14 }}>
                  {Math.abs(gap) < 0.01
                    ? `รวม ${fmt(itemsSum)} ตรงกับใบเสร็จ`
                    : gap > 0
                      ? `ขาดอีก ${fmt(gap)} น่าจะมีรายการที่หนูอ่านไม่เจอ`
                      : `เกินใบเสร็จ ${fmt(-gap)} เช็กบรรทัดที่ไม่ใช่รายการ`}
                </T>
              </View>
            )}
            {parsed.notReceipt && (
              <Card tone="soft" style={{ gap: 8 }}>
                <T style={{ color: C.muted, fontSize: 13 }}>
                  {parsed.unparsed.length ? `หนูอ่านได้ ${parsed.unparsed.length} บรรทัด แต่ไม่เจอราคาหรือยอดรวม` : 'หนูอ่านตัวหนังสือในรูปไม่ได้เลย'}
                </T>
                {parsed.unparsed.slice(0, 12).map((line, i) => (
                  <T key={`${i}-${line}`} style={{ color: C.ink, fontSize: 13 }} numberOfLines={1}>
                    {line}
                  </T>
                ))}
                {parsed.unparsed.length > 0 && (
                  <Button
                    kind="secondary"
                    label="นี่คือใบเสร็จนะ อ่านต่อ"
                    onPress={() => {
                      const r = parseReceiptText(parsed.unparsed.join('\n'), { force: true });
                      setParsed({ ...r, items: r.items.map(toRow) });
                    }}
                  />
                )}
              </Card>
            )}
            {!parsed.notReceipt && parsed.unparsed.length > 0 && (
              <Card tone="soft" style={{ gap: 6 }}>
                <T style={{ color: C.muted, fontSize: 13 }}>บรรทัดที่หนูอ่านไม่ออก แตะ + ถ้าเป็นรายการในบิล</T>
                {parsed.unparsed.map((line, i) => (
                  <View key={`${i}-${line}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <T style={{ flex: 1, color: C.ink, fontSize: 13 }} numberOfLines={2}>{line}</T>
                    <IconButton label="เพิ่มเป็นรายการ" size={32} bg={C.surface} onPress={() => addFromLine(line)}>
                      <Plus size={16} color={C.ink} />
                    </IconButton>
                  </View>
                ))}
              </Card>
            )}
            <Card tone="soft" style={{ gap: 6 }}>
              {[
                ['Subtotal', parsed.subtotal.value],
                [`Service Charge${parsed.serviceCharge.rate ? ` ${parsed.serviceCharge.rate}%` : ''}`, parsed.serviceCharge.value],
                [`VAT${parsed.vat.rate ? ` ${parsed.vat.rate}%` : ''}`, parsed.vat.value],
                ['ส่วนลด', parsed.discount.value],
                ['ยอดสุทธิ', parsed.total.value],
              ].map(([k, v]) => (
                <View key={String(k)} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T style={{ color: C.muted }}>{String(k)}</T>
                  <T style={{ color: v === null ? C.accentInk : C.ink }}>{v === null ? 'ไม่พบ' : fmt(v as number)}</T>
                </View>
              ))}
            </Card>
          </ScrollView>
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', gap: 10 }}>
            {parsed.notReceipt ? (
              <Button style={{ flex: 1 }} label="ถ่ายใบเสร็จใหม่" icon={<Camera size={20} color={C.ink} />} onPress={() => { setError(null); shoot(); }} />
            ) : (
              <>
                <Button kind="secondary" style={{ width: 130 }} label="เก็บไว้ก่อน" icon={<Archive size={18} />} onPress={keepForLater} />
                <Button style={{ flex: 1 }} label="ใช้รายการนี้" onPress={confirm} disabled={!parsed.items.length} />
              </>
            )}
          </View>
        </>
      ) : null}
      <Companion bottom={step === 'review' ? 96 : 20} mood={step === 'reading' ? 'peek' : error ? 'tired' : missing || parsed?.notReceipt ? 'worry' : step === 'review' ? 'cheer' : 'idle'} say={sayNow} />
    </SafeAreaView>
  );
}
