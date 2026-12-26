/**
 * ส่งรูปบนเว็บ: ทำรูปเสร็จแล้วโชว์ให้เห็นก่อน มีปุ่มส่งต่อ (Safari ให้เปิดหน้าส่งได้เฉพาะตอนเพิ่งแตะปุ่ม ทำรูปนานกว่านั้นจะโดนปฏิเสธ)
 * เครื่องที่ส่งไฟล์จากเว็บไม่ได้ กดค้างที่รูปเพื่อบันทึก หรือกดดาวน์โหลด
 */
import type { RefObject } from 'react';
import html2canvas from 'html2canvas';
import { FONT } from './fonts';
import { C } from './theme';

export const canShareImage = async () => true;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a DOM node on the web
export async function shareImage(ref: RefObject<any>, title: string): Promise<void> {
  await document.fonts.ready;
  const canvas = await html2canvas(ref.current as HTMLElement, { scale: 2, backgroundColor: null, logging: false, useCORS: true });
  const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
  const file = new File([blob], 'khotan.png', { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  const canSend = !!navigator.canShare?.({ files: [file] });

  await new Promise<void>((done) => {
    const back = document.createElement('div');
    back.setAttribute('role', 'dialog');
    back.setAttribute('aria-modal', 'true');
    back.setAttribute('aria-label', title);
    back.style.cssText = `position:fixed;inset:0;z-index:9998;background:rgba(36,30,58,.92);display:flex;flex-direction:column;align-items:center;gap:14px;padding:20px 20px calc(20px + env(safe-area-inset-bottom));box-sizing:border-box;font-family:${FONT.regular},sans-serif;color:#fff`;
    const img = document.createElement('img');
    img.src = url;
    img.alt = title;
    img.style.cssText = 'flex:1;min-height:0;max-width:100%;object-fit:contain;border-radius:12px';
    const tip = document.createElement('div');
    tip.textContent = 'กดค้างที่รูปเพื่อบันทึกลงเครื่องได้';
    tip.style.cssText = 'font-size:13px;opacity:.8';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;width:100%';
    const button = (text: string, bg: string, color: string, flex: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.style.cssText = `flex:${flex};min-height:50px;border:0;border-radius:16px;background:${bg};color:${color};font:500 16px ${FONT.medium},sans-serif;cursor:pointer`;
      return b;
    };
    const close = () => {
      back.remove();
      URL.revokeObjectURL(url);
      done();
    };
    const no = button('ปิด', 'rgba(255,255,255,.16)', '#fff', '1');
    no.onclick = close;
    const send = button(canSend ? 'ส่งรูป' : 'ดาวน์โหลดรูป', C.strong, C.onStrong, '2');
    send.onclick = () => {
      if (canSend) {
        navigator.share({ files: [file] }).then(close, () => undefined); // ปิดหน้าส่งโดยไม่ส่ง: ยังเห็นรูปอยู่ ลองใหม่ได้
        return;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = 'khotan.png';
      a.click();
      setTimeout(close, 500);
    };
    row.append(no, send);
    back.append(img, tip, row);
    document.body.append(back);
    send.focus();
  });
}
