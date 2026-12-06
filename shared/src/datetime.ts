/** Bill date-time, shown and stored as "06/12/2026 15:18" (day first, Christian year). */

const pad = (n: number) => String(n).padStart(2, '0');

export function formatDateTime(d: Date): string {
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Reads "06/12/2026 15:18", "6-12-69", "06.12.2569", "2026-12-06T15:18". Buddhist years (2500+ or
 * two digits 60+) become Christian. Returns null when there is no date in it.
 */
export function parseDateTime(s: string | null | undefined): Date | null {
  if (!s) return null;
  const time = /(\d{1,2})[:.](\d{2})(?!\d)(?![./-]\d)/.exec(s.replace(/^\s*\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}/, ''));
  let y: number, m: number, d: number;
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  const dmy = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dmy) [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
  else return null;
  if (y < 100) y += y >= 60 ? 2500 : 2000;
  if (y > 2400) y -= 543;
  const hh = time ? Number(time[1]) : 0;
  const mm = time ? Number(time[2]) : 0;
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) return null;
  const out = new Date(y, m - 1, d, hh, mm);
  return out.getDate() === d ? out : null;
}

/** Receipt date + time ("06/12/2026", "15:18") → "06/12/2026 15:18". Keeps the text as-is if it can't be read. */
export function joinDateTime(date: string | null | undefined, time?: string | null): string {
  if (!date) return '';
  const d = parseDateTime(`${date} ${time ?? ''}`.trim());
  if (!d) return [date, time].filter(Boolean).join(' ');
  const s = formatDateTime(d);
  return time || /\d[:.]\d{2}/.test(date.replace(/^\s*\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}/, '')) ? s : s.slice(0, 10);
}
