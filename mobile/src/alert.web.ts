/** Alert บนเว็บ: กล่องกลางจอหน้าตาเดียวกับแอป ใช้แบบเดียวกับ Alert.alert ของ React Native */
import type { AlertButton, AlertOptions } from 'react-native';
import { FONT } from './fonts';
import { C } from './theme';

const el = (tag: string, css: Partial<CSSStyleDeclaration>, text?: string) => {
  const e = document.createElement(tag);
  Object.assign(e.style, css);
  if (text !== undefined) e.textContent = text; // textContent: ชื่อบิลที่คนพิมพ์เองจะไม่กลายเป็น HTML
  return e;
};

function show(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
  const before = document.activeElement as HTMLElement | null;
  const list = buttons?.length ? buttons : [{ text: 'ตกลง' }];
  const back = el('div', { position: 'fixed', inset: '0', zIndex: '9999', background: C.overlay, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' });
  const box = el('div', { boxSizing: 'border-box', width: '100%', maxWidth: '320px', background: C.surface, borderRadius: '20px', padding: '20px', color: C.ink, fontFamily: `${FONT.regular}, sans-serif` });
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', [title, message].filter(Boolean).join(' '));
  box.append(el('div', { fontFamily: `${FONT.medium}, sans-serif`, fontSize: '18px', lineHeight: '1.4' }, title));
  if (message) box.append(el('div', { color: C.muted, fontSize: '14px', lineHeight: '1.5', marginTop: '4px', whiteSpace: 'pre-line' }, message));
  const row = el('div', { display: 'flex', flexDirection: list.length > 2 ? 'column' : 'row', gap: '10px', marginTop: '18px' });
  const close = (b?: AlertButton) => {
    document.removeEventListener('keydown', key, true);
    back.remove();
    before?.focus?.();
    b?.onPress?.();
  };
  const cancel = list.find((b) => b.style === 'cancel');
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (cancel || list.length === 1) close(cancel ?? list[0]);
  };
  const main = [...list].reverse().find((b) => b.style !== 'cancel') ?? list[0];
  for (const b of list) {
    const strong = b === main;
    const danger = b.style === 'destructive';
    const btn = el(
      'button',
      { flex: '1', minHeight: '46px', border: '0', borderRadius: '14px', cursor: 'pointer', fontFamily: `${FONT.medium}, sans-serif`, fontSize: '16px', background: strong ? (danger ? C.danger : C.strong) : C.soft, color: strong ? C.onStrong : C.ink },
      b.text ?? 'ตกลง',
    ) as HTMLButtonElement;
    btn.type = 'button';
    btn.onclick = () => close(b);
    row.append(btn);
  }
  box.append(row);
  back.append(box);
  back.onclick = (e) => {
    if (e.target !== back) return;
    if (options?.cancelable || cancel) close(cancel);
  };
  document.addEventListener('keydown', key, true);
  document.body.append(back);
  (row.children[list.indexOf(main!)] as HTMLElement).focus();
}

export const Alert = { alert: show };
