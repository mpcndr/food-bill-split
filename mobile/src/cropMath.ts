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

/** An image drawn with resizeMode "contain" inside a box: where it sits and how much it is scaled. */
export function containBox(box: { width: number; height: number }, image: { width: number; height: number }) {
  const scale = Math.min(box.width / image.width, box.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height, scale };
}

/** A rectangle drawn over the shown image (relative to the image's top-left) → photo pixels. */
export function shownRectToPhoto(rect: Rect, scale: number, photo: { width: number; height: number }): Rect {
  const x = Math.max(0, Math.round(rect.x / scale));
  const y = Math.max(0, Math.round(rect.y / scale));
  return {
    x,
    y,
    width: Math.min(photo.width - x, Math.round(rect.width / scale)),
    height: Math.min(photo.height - y, Math.round(rect.height / scale)),
  };
}

/** Keep a crop rectangle inside the image and not smaller than `min` on either side. */
export function clampRect(r: Rect, bounds: { width: number; height: number }, min = 60): Rect {
  const width = Math.max(min, Math.min(r.width, bounds.width));
  const height = Math.max(min, Math.min(r.height, bounds.height));
  return {
    x: Math.max(0, Math.min(r.x, bounds.width - width)),
    y: Math.max(0, Math.min(r.y, bounds.height - height)),
    width,
    height,
  };
}
