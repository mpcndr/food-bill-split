/**
 * ใครกินกี่ชิ้น: กติกาเดียวใช้ทั้งหน้าเลือกคนกินและหน้าแก้รายการ
 * - จานเดียว (x1): กินหรือไม่กิน คนที่กินหารเท่ากัน
 * - หลายชิ้น (xN): นับเป็นชิ้น คนหนึ่งไม่เกิน N และรวมทุกคนไม่เกิน N
 *   ยกเว้นทุกคนคนละ 1 คือแบ่งกันกิน (2 จาน กิน 4 คน) อันนี้คนเกินจำนวนชิ้นได้
 */
type Shares = Record<string, number>;

const eaters = (s: Shares): Shares => Object.fromEntries(Object.entries(s).filter(([, n]) => n > 0));
const sum = (s: Shares) => +Object.values(s).reduce((a, b) => a + b, 0).toFixed(4);

/** Most pieces one person can have (also the most everybody can have together). */
export function maxPieces(qty: number | null): number {
  return qty !== null && qty >= 2 ? Math.floor(qty) : 1;
}

/** Everybody who eats has the same portion: the dish is simply shared. */
export function sharedEqually(shares: Shares): boolean {
  const v = Object.values(eaters(shares));
  return v.every((n) => n === v[0]);
}

function allowed(shares: Shares, qty: number | null): boolean {
  return sum(shares) <= maxPieces(qty) || Object.values(shares).every((n) => n <= 1);
}

/** One piece more or less for a person; null when that isn't possible. Old half portions go to whole ones. */
export function stepPieces(shares: Shares, id: string, by: 1 | -1, qty: number | null): Shares | null {
  const now = shares[id] ?? 0;
  if (maxPieces(qty) === 1) {
    if (by === 1 ? now > 0 : now <= 0) return null;
    const next = Object.fromEntries(Object.keys(eaters(shares)).map((k) => [k, 1]));
    if (by === 1) next[id] = 1;
    else delete next[id];
    return next;
  }
  const v = by === 1 ? Math.floor(now) + 1 : Math.ceil(now) - 1;
  if (v < 0) return null;
  const next = eaters({ ...shares, [id]: v });
  return by === -1 || allowed(next, qty) ? next : null;
}

/** After the number of pieces or the eaters changed: portions that no longer fit become an equal split. */
export function fitPieces(shares: Shares, qty: number | null): Shares {
  const s = eaters(shares);
  return allowed(s, qty) ? s : Object.fromEntries(Object.keys(s).map((k) => [k, 1]));
}
