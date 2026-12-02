/** Round to 2 decimals (satang), half away from zero, robust to float noise. */
export function round2(n: number): number {
  const s = Math.sign(n) || 1;
  return (s * Math.round(Math.abs(n) * 100 + 1e-6)) / 100;
}

export function toCents(n: number): number {
  return Math.round(n * 100 + (n >= 0 ? 1e-7 : -1e-7));
}

/**
 * Round a list of exact amounts to satang so that they add up exactly to `targetCents`
 * (largest-remainder method). Differences are pushed to the entries with the largest
 * fractional parts first, so no one is shifted by more than one satang per step.
 */
export function allocateCents(exact: number[], targetCents: number): number[] {
  if (exact.length === 0) return [];
  const raw = exact.map((v) => v * 100);
  const base = raw.map((v) => Math.floor(v + 1e-7));
  let diff = targetCents - base.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ i, frac: v - base[i] }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  const out = base.slice();
  let k = 0;
  while (diff > 0) {
    out[order[k % order.length].i] += 1;
    diff--;
    k++;
  }
  k = 0;
  while (diff < 0) {
    out[order[order.length - 1 - (k % order.length)].i] -= 1;
    diff++;
    k++;
  }
  return out.map((c) => c / 100);
}

const fmt2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** 1,576.00 */
export function formatMoney(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  return fmt2.format(round2(n));
}

/** 8,307 (keeps decimals only when present) */
export function formatMoneyShort(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  return fmt0.format(round2(n));
}

/**
 * Parse a number typed by a person, printed on a receipt or found in a spreadsheet cell.
 * Accepts "1,576.00", "1 576", "฿128", "128.-", "(30.00)". Returns null when unsure.
 */
export function parseNumber(input: unknown): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (typeof input !== 'string') return null;
  let s = input.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/฿|บาท|THB|\.-$|-$/gi, '').trim();
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1).trim();
  }
  // thousands separators: comma or space between digit groups
  s = s.replace(/(\d)[,\s](?=\d{3}(\D|$))/g, '$1');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}
