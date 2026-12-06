import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Archive, Camera, Image as ImageIcon, Plus, RotateCcw } from 'lucide-react-native';
import { addParsedReceipt, currencyInfo, parseNumber, parseReceiptText, receiptCheck, type ParsedItem, type ParsedReceipt } from '@bill/shared';
import { notAllowed, useBill, useStore } from '../../../src/store';
import { newDraftId, readPhoto, savePhoto } from '../../../src/drafts';
import { ocrFeedback, ocrReceipt } from '../../../src/api';
import { Button, Card, Header, IconButton, T } from '../../../src/components/ui';
import { Companion } from '../../../src/components/Companion';
import { ReceiptCamera, type Captured } from '../../../src/components/ReceiptCamera';
import { CurrencyField } from '../../../src/components/CurrencyField';
import { SwipeRow } from '../../../src/components/SwipeRow';
import { ReceiptCropper, type Picked } from '../../../src/components/ReceiptCropper';
import { C, fmt, R, shadow } from '../../../src/theme';

type Step = 'pick' | 'camera' | 'crop' | 'reading' | 'review';
/** Each row gets a stable key so deleting one row never shifts another row's inputs. */
type Row = ParsedItem & { key: string; priceText: string; learned?: boolean };
type Review = Omit<ParsedReceipt, 'items'> & { items: Row[] };
let rowSeq = 0;
/** ocrName: what OCR read before anyone (or the learned memory) changed it, sent back as feedback. */
const toRow = (it: ParsedItem): Row => ({ ...it, learned: (it as Partial<Row>).learned ?? (!!it.ocrName && it.ocrName !== it.name), ocrName: it.ocrName ?? it.name, key: `r${++rowSeq}`, priceText: it.lineTotal === null ? '' : String(it.lineTotal) });

export default function ScanScreen() {
  const { id, draft: draftParam } = useLocalSearchParams<{ id: string; draft?: string }>();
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
      setParsed({ ...r, items: r.items.map(toRow) });
      setStep('review');
    } catch (e) {
      if (seq !== readSeq.current) return;
      setError(e instanceof Error ? e.message : String(e));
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
    if (res.canceled || !res.assets?.length) return setStep((s) => (s === 'camera' ? 'camera' : 'pick'));
    const a = res.assets[0];
    setPicked({ uri: a.uri, width: a.width, height: a.height });
    setStep('crop');
  };

  const patchItem = (key: string, p: Partial<Row>, field?: ParsedItem['uncertain'][number]) =>
    setParsed((r) => r && { ...r, items: r.items.map((it) => (it.key === key ? { ...it, ...p, uncertain: field ? it.uncertain.filter((f) => f !== field) : it.uncertain } : it)) });
  const removeItem = (key: string) => setParsed((r) => r && { ...r, items: r.items.filter((it) => it.key !== key) });

  const confirm = () => {
    if (!parsed) return;
    if (!perms?.create.item || !perms.create.receipt) return notAllowed(perms, 'เพิ่มรายการในบิลนี้');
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
          : missing
          ? `มี ${missing} รายการที่หนูอ่านไม่ชัด (สีชมพู) ช่วยดูหน่อยน้า`
          : 'อ่านครบแล้ว! ดูอีกทีแล้วกดใช้ได้เลย'
        : error
          ? `อ่านไม่ได้: ${error}`
          : 'วางใบเสร็จบนพื้นเรียบ แสงพอ ไม่เอียงนะคะ';
  const sayNow = step === 'reading' ? 'แป๊บนะ หนูกำลังอ่าน~ ไม่อยากรอก็กดเก็บไว้ก่อนได้น้า' : say;

  if (step === 'crop' && picked) {
    return <ReceiptCropper photo={picked} onDone={read} onCancel={() => setStep('pick')} />;
  }
  if (step === 'camera') {
    return <ReceiptCamera onCapture={read} onLibrary={pickLibrary} onCancel={() => setStep('pick')} />;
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
            <Button style={{ flex: 1 }} label="ถ่ายรูป" icon={<Camera size={20} color={C.ink} />} disabled={step === 'reading'} onPress={() => { setError(null); setStep('camera'); }} />
            <Button kind="secondary" style={{ flex: 1 }} label="คลังรูป" icon={<ImageIcon size={20} color={C.ink} />} disabled={step === 'reading'} onPress={pickLibrary} />
          </View>
        </View>
      ) : parsed ? (
        <>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200, gap: 10 }} keyboardShouldPersistTaps="handled">
            {!parsed.notReceipt && (parsed.currency || bill.currency) ? (
              <Card tone="soft" style={{ gap: 6 }}>
                {parsed.currency && parsed.currency !== (bill.currency?.code ?? 'THB') ? (
                  <T style={{ fontSize: 13, color: C.accentInk }}>
                    ใบนี้ดูเหมือนเป็นเงิน{currencyInfo(parsed.currency).name} ใช่ไหม เลือกให้ถูกแล้วหนูคิดเป็นบาทให้ตอนสรุปยอด
                  </T>
                ) : null}
                <CurrencyField value={bill.currency} onChange={(c) => update((b) => ({ ...b, currency: c }))} />
              </Card>
            ) : null}
            {parsed.warnings.map((w, i) => (
              <View key={`${i}-${w}`} style={{ backgroundColor: C.accentSoft, borderRadius: R.md, padding: 10 }}>
                <T style={{ color: C.accentInk, fontSize: 13 }}>{w}</T>
              </View>
            ))}
            {parsed.items.length > 0 && (
              <T style={{ fontSize: 12, color: C.muted, textAlign: 'center' }}>แตะเพื่อแก้, ปัดไปทางซ้ายเพื่อลบ</T>
            )}
            {parsed.items.map((it) => {
              const u = new Set(it.uncertain);
              return (
                <SwipeRow key={it.key} onDelete={() => removeItem(it.key)} label="ลบรายการ" radius={R.md}>
                <View style={[{ backgroundColor: C.surface, borderRadius: R.md, padding: 10, flexDirection: 'row', gap: 8, alignItems: 'center' }, shadow]}>
                  <View style={{ flex: 1 }}>
                    <TextInput
                      value={it.name}
                      placeholder="อ่านชื่อไม่ออก ใส่ชื่อ"
                      placeholderTextColor={C.accentInk}
                      onChangeText={(t) => patchItem(it.key, { name: t, learned: false }, 'name')}
                      accessibilityLabel="ชื่อรายการ"
                      style={{ color: C.ink, fontSize: 15, padding: 6, borderRadius: 8, backgroundColor: u.has('name') ? C.accentSoft : 'transparent' }}
                    />
                    {it.learned ? (
                      <T style={{ fontSize: 11, color: C.muted, paddingHorizontal: 6 }} numberOfLines={1}>
                        หนูจำจากที่เคยแก้ไว้ (อ่านได้ว่า {it.ocrName})
                      </T>
                    ) : null}
                  </View>
                  <TextInput
                    value={it.priceText}
                    placeholder="?"
                    keyboardType="decimal-pad"
                    onChangeText={(t) => patchItem(it.key, { priceText: t, lineTotal: parseNumber(t) }, 'lineTotal')}
                    accessibilityLabel="ราคารวม"
                    style={{ width: 90, textAlign: 'right', color: C.ink, fontSize: 15, padding: 6, borderRadius: 8, backgroundColor: u.has('lineTotal') || it.lineTotal === null ? C.accentSoft : C.soft }}
                  />
                  {it.discount ? (
                    <T style={{ position: 'absolute', right: 12, bottom: 0, fontSize: 11, color: C.muted }}>ลด {fmt(it.discount)}</T>
                  ) : null}
                </View>
                </SwipeRow>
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
            <Button kind="dashed" label="ถ่ายใบนี้ใหม่" icon={<Camera size={18} />} onPress={() => setStep('pick')} />
            {gap !== null && (
              <View style={{ backgroundColor: Math.abs(gap) < 0.01 ? C.soft : C.accentSoft, borderRadius: R.md, padding: 10 }}>
                <T style={{ color: Math.abs(gap) < 0.01 ? C.ink : C.accentInk, fontSize: 14 }}>
                  {Math.abs(gap) < 0.01
                    ? `รวมรายการ ${fmt(itemsSum)} ตรงกับใบเสร็จแล้ว`
                    : gap > 0
                      ? `รวมรายการ ${fmt(itemsSum)} ยังขาดอีก ${fmt(gap)} บาท น่าจะมีรายการที่หนูอ่านไม่เจอ`
                      : `รวมรายการ ${fmt(itemsSum)} เกินใบเสร็จ ${fmt(-gap)} บาท เช็กรายการที่ไม่ใช่อาหารหน่อยน้า`}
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
                <T style={{ color: C.muted, fontSize: 13 }}>บรรทัดที่หนูอ่านไม่ออก แตะ + ถ้าเป็นรายการอาหาร</T>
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
              <Button style={{ flex: 1 }} label="ถ่ายใบเสร็จใหม่" icon={<Camera size={20} color={C.ink} />} onPress={() => { setError(null); setStep('camera'); }} />
            ) : (
              <>
                <Button kind="secondary" style={{ width: 130 }} label="เก็บไว้ก่อน" icon={<Archive size={18} />} onPress={keepForLater} />
                <Button style={{ flex: 1 }} label="ใช้รายการนี้" onPress={confirm} disabled={!parsed.items.length} />
              </>
            )}
          </View>
        </>
      ) : null}
      <Companion bottom={step === 'review' ? 96 : 20} mood={step === 'reading' ? 'peek' : error || missing || parsed?.notReceipt ? 'worry' : step === 'review' ? 'cheer' : 'idle'} say={sayNow} />
    </SafeAreaView>
  );
}
