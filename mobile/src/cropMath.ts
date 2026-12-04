/**
 * Where the on-screen guide frame lands in the photo.
 * The preview fills the screen ("cover"), so the photo is scaled until it covers the view and the
 * overflow is cut off evenly on both sides. We undo that to find the frame in photo pixels.
 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function frameToPhotoRect(view: { width: number; height: number }, frame: Rect, photo: { width: number; height: number }, margin = 0.04): Rect {
  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const offX = (photo.width * scale - view.width) / 2;
  const offY = (photo.height * scale - view.height) / 2;
  // a little extra around the frame so the receipt's edges are never cut
  const mx = frame.width * margin;
  const my = frame.height * margin;
  const x = Math.max(0, (frame.x - mx + offX) / scale);
  const y = Math.max(0, (frame.y - my + offY) / scale);
  const right = Math.min(photo.width, (frame.x + frame.width + mx + offX) / scale);
  const bottom = Math.min(photo.height, (frame.y + frame.height + my + offY) / scale);
  return { x: Math.round(x), y: Math.round(y), width: Math.round(right - x), height: Math.round(bottom - y) };
}

/** Width that OCR reads best at: text about 30–40 px high. Bigger only costs upload time. */
export function ocrWidth(width: number): number {
  return Math.max(1200, Math.min(1800, width));
}
