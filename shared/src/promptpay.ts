/**
 * PromptPay QR (Thai QR Payment, EMVCo). Any Thai banking app can scan it; with an amount the
 * app fills it in for the payer.
 */

/** Digits only. A 10-digit mobile, a 13-digit national/tax ID, or a 15-digit e-wallet ID. */
export function normalizePromptPayId(input: string): string | null {
  const d = input.replace(/\D/g, '');
  if (/^0\d{9}$/.test(d) || /^\d{13}$/.test(d) || /^\d{15}$/.test(d)) return d;
  return null;
}

/** "0812345678" → "081-234-5678", ID → "1-2345-67890-12-3". */
export function formatPromptPayId(id: string): string {
  if (id.length === 10) return `${id.slice(0, 3)}-${id.slice(3, 6)}-${id.slice(6)}`;
  if (id.length === 13) return `${id[0]}-${id.slice(1, 5)}-${id.slice(5, 10)}-${id.slice(10, 12)}-${id[12]}`;
  return id;
}

const tlv = (tag: string, value: string) => `${tag}${String(value.length).padStart(2, '0')}${value}`;

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as EMVCo requires. */
export function crc16(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** The text to put in the QR. Returns null when the PromptPay ID is not valid. */
export function promptPayPayload(idInput: string, amount?: number | null): string | null {
  const id = normalizePromptPayId(idInput);
  if (!id) return null;
  const target =
    id.length === 10
      ? tlv('01', `0066${id.slice(1)}`.padStart(13, '0'))
      : id.length === 13
        ? tlv('02', id)
        : tlv('03', id);
  const withAmount = amount != null && amount > 0;
  const body =
    tlv('00', '01') +
    tlv('01', withAmount ? '12' : '11') +
    tlv('29', tlv('00', 'A000000677010111') + target) +
    tlv('53', '764') +
    (withAmount ? tlv('54', amount!.toFixed(2)) : '') +
    tlv('58', 'TH') +
    '6304';
  return body + crc16(body);
}

// ─── QR ที่ได้จากแอปธนาคาร ───────────────────────────────────────────────────
// คนที่อยากใช้ QR จากแอปธนาคารของตัวเอง: แอปอ่าน QR ในรูปแล้ววาดใหม่ให้คม ถ้าเป็น Thai QR
// (PromptPay / EMVCo) ใส่ยอดของแต่ละคนลงไปได้ด้วย แบบเดียวกับ QR ที่เราสร้างจากเบอร์

interface Tlv {
  tag: string;
  value: string;
}

/** Top-level EMVCo fields, or null when the text is not well formed. */
export function parseEmv(payload: string): Tlv[] | null {
  const out: Tlv[] = [];
  let i = 0;
  while (i < payload.length) {
    const tag = payload.slice(i, i + 2);
    const len = Number(payload.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(tag) || !Number.isInteger(len) || i + 4 + len > payload.length) return null;
    out.push({ tag, value: payload.slice(i + 4, i + 4 + len) });
    i += 4 + len;
  }
  return out;
}

/** A Thai QR Payment payload with a correct checksum (what Thai bank apps show to receive money). */
export function isThaiQr(payload: string): boolean {
  const f = parseEmv(payload.trim());
  if (!f) return false;
  const get = (t: string) => f.find((x) => x.tag === t)?.value;
  const crc = get('63');
  if (get('00') !== '01' || get('58') !== 'TH' || !crc) return false;
  const body = payload.trim().slice(0, -4);
  return crc16(body) === crc.toUpperCase();
}

/**
 * The same Thai QR with an amount in it (or with the amount taken out when amount is null).
 * Returns null when the payload is not a Thai QR, so the caller keeps the QR as it is.
 */
export function setQrAmount(payload: string, amount: number | null): string | null {
  if (!isThaiQr(payload)) return null;
  const withAmount = amount != null && amount > 0;
  const fields = parseEmv(payload.trim())!.filter((f) => f.tag !== '63' && f.tag !== '54' && f.tag !== '01');
  fields.push({ tag: '01', value: withAmount ? '12' : '11' });
  if (withAmount) fields.push({ tag: '54', value: amount!.toFixed(2) });
  fields.sort((a, b) => Number(a.tag) - Number(b.tag));
  const body = fields.map((f) => tlv(f.tag, f.value)).join('') + '6304';
  return body + crc16(body);
}
