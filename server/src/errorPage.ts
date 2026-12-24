/** หน้า HTML บอกปัญหา สำหรับลิงก์ที่เปิดในเบราว์เซอร์ (API ยังตอบ JSON ผ่าน reply.ts เหมือนเดิม) */
import type { Response } from 'express';

const COPY = {
  400: { title: 'ลิงก์นี้ใช้ไม่ได้แล้ว', body: 'ลิงก์หมดอายุหรือข้อมูลไม่ครบ กลับไปที่แอปขอทานแล้วลองอีกครั้ง' },
  404: { title: 'ไม่เจอหน้านี้', body: 'ลิงก์อาจไม่ครบ หรือหน้านี้ไม่มีแล้ว' },
  500: { title: 'เซิร์ฟเวอร์มีปัญหา', body: 'ไม่ได้เกิดจากคุณ รอสักครู่แล้วลองใหม่' },
} as const;

/** ข้อความมาจาก COPY เท่านั้น อย่าส่ง err.message หรือค่าจาก request เข้ามาในหน้านี้ */
export function errorPage(res: Response, status: keyof typeof COPY): void {
  const { title, body } = COPY[status];
  res.status(status).type('html').send(`<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | ขอทาน</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F4F3F7;color:#241E3A;font:400 16px/1.6 Kanit,"Noto Sans Thai",Thonburi,sans-serif}
main{box-sizing:border-box;width:min(360px,calc(100% - 48px));padding:32px 24px;background:#fff;border-radius:18px;text-align:center}
h1{margin:0 0 6px;font-size:24px;font-weight:500}
p{margin:0;color:#5E596E}
</style>
</head>
<body><main><h1>${title}</h1><p>${body}</p></main></body>
</html>`);
}
