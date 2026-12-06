/**
 * Find the receipt paper in a photo, so the table around it (wood grain, a dark mat, a hand) is cut
 * off before OCR. Works on a small grayscale copy: the paper is the widest run of mostly-bright
 * columns, then the tallest run of mostly-bright rows inside it.
 */
export interface PaperRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Otsu threshold of 8-bit gray pixels. */
export function otsu(gray: Uint8Array): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of gray) hist[v]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/** Longest run of true, allowing short gaps (a fold or a dark logo across the paper). */
function longestRun(flags: boolean[], maxGap: number): [number, number] | null {
  let best: [number, number] | null = null;
  let start = -1;
  let lastTrue = -1;
  for (let i = 0; i <= flags.length; i++) {
    const on = i < flags.length && flags[i];
    if (on) {
      if (start < 0) start = i;
      lastTrue = i;
    } else if (start >= 0 && (i === flags.length || i - lastTrue > maxGap)) {
      if (!best || lastTrue - start > best[1] - best[0]) best = [start, lastTrue];
      start = -1;
    }
  }
  return best;
}

/**
 * Where the paper is, in the small image's pixels, with a small margin. null = no clear paper
 * (already cropped tight, or a screenshot): use the whole image.
 */
export function findPaper(gray: Uint8Array, width: number, height: number): PaperRect | null {
  if (gray.length !== width * height || width < 20 || height < 20) return null;
  // paper is the bright side of the threshold; a little stricter so light wood doesn't count
  const t = Math.min(250, otsu(gray) + 10);
  const bright = (x: number, y: number) => gray[y * width + x] > t;

  const colFlags: boolean[] = [];
  for (let x = 0; x < width; x++) {
    let n = 0;
    for (let y = 0; y < height; y++) if (bright(x, y)) n++;
    colFlags.push(n / height > 0.45);
  }
  const cols = longestRun(colFlags, Math.ceil(width * 0.02));
  if (!cols) return null;

  const rowFlags: boolean[] = [];
  const w = cols[1] - cols[0] + 1;
  for (let y = 0; y < height; y++) {
    let n = 0;
    for (let x = cols[0]; x <= cols[1]; x++) if (bright(x, y)) n++;
    rowFlags.push(n / w > 0.5);
  }
  const rows = longestRun(rowFlags, Math.ceil(height * 0.03));
  if (!rows) return null;

  const mx = Math.round(width * 0.02);
  const my = Math.round(height * 0.01);
  const rect = {
    x: Math.max(0, cols[0] - mx),
    y: Math.max(0, rows[0] - my),
    width: Math.min(width, cols[1] + mx + 1) - Math.max(0, cols[0] - mx),
    height: Math.min(height, rows[1] + my + 1) - Math.max(0, rows[0] - my),
  };
  const area = (rect.width * rect.height) / (width * height);
  // too small = probably not the paper; almost everything = nothing worth cutting
  if (area < 0.15 || area > 0.92) return null;
  return rect;
}
