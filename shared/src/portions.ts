/**
 * ใครกินกี่ชิ้น: กติกาเดียวใช้ทั้งหน้าเลือกคนกินและหน้าแก้รายการ
 * - จานเดียว (x1): กินหรือไม่กิน คนที่กินหารเท่ากัน
 * - หลายชิ้น (xN): นับเป็นชิ้น ครึ่งชิ้นได้ (แบ่งชิ้นเดียวกันสองคน) รวมทุกคนไม่เกิน N
 *   ยกเว้นทุกคนคนละ 1 คือแบ่งกันกิน (2 จาน กิน 4 คน) อันนี้คนเกินจำนวนชิ้นได้
 * - กด + และ - ทีละ 1 เท่ากัน ครึ่งชิ้นมีเฉพาะตอนครบ N แล้วมีคนมาแบ่ง:
 *   A 2 แล้วกด + ที่ B -> A 1.5, B 0.5 / กด - ที่ B ออก ครึ่งนั้นกลับไปหา A เป็น 2
 *   ทำเฉพาะตอนที่มีคนเดียวให้แบ่ง ถ้ามีหลายคนเดาไม่ได้ว่าของใคร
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
  return sum(shares) <= maxPieces(qty) || Object.values(eaters(shares)).every((n) => n === 1);
}

/** More or less for a person; null when that isn't possible. */
export function stepPieces(shares: Shares, id: string, by: 1 | -1, qty: number | null): Shares | null {
  const now = shares[id] ?? 0;
  if (maxPieces(qty) === 1) {
    if (by === 1 ? now > 0 : now <= 0) return null;
    const next = Object.fromEntries(Object.keys(eaters(shares)).map((k) => [k, 1]));
    if (by === 1) next[id] = 1;
    else delete next[id];
    return next;
  }
  const put = (v: number, from: Shares = shares) => eaters({ ...from, [id]: v });
  const half = !Number.isInteger(now);
  if (by === -1) {
    if (now <= 0) return null;
    const next = put(half ? Math.floor(now) : now - 1);
    // เลิกแบ่งชิ้นที่แบ่งกันอยู่: ครึ่งนั้นเป็นของอีกคนทั้งชิ้น
    const others = Object.entries(next).filter(([k, n]) => k !== id && !Number.isInteger(n));
    if (now % 1 === 0.5 && others.length === 1 && others[0][1] % 1 === 0.5) next[others[0][0]] += 0.5;
    return next;
  }
  for (const v of half ? [Math.ceil(now)] : [now + 1, now + 0.5]) if (allowed(put(v), qty)) return put(v);
  const donors = Object.entries(shares).filter(([k, n]) => k !== id && n >= now + 1);
  if (donors.length !== 1) return null;
  const next = put(now + 0.5, { ...shares, [donors[0][0]]: donors[0][1] - 0.5 });
  return allowed(next, qty) ? next : null;
}

/** After the number of pieces or the eaters changed: portions that no longer fit become an equal split. */
export function fitPieces(shares: Shares, qty: number | null): Shares {
  const s = eaters(shares);
  return allowed(s, qty) ? s : Object.fromEntries(Object.keys(s).map((k) => [k, 1]));
}
