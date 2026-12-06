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
