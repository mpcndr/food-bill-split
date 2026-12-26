# ขอทาน Backend API

Express 5 ที่ `server/` พอร์ต 3001 (ตั้งด้วย `PORT`) ทุก endpoint อยู่ใต้ `/api` รับและตอบ JSON เป็น UTF-8

- **รูปแบบ:** ทุก response เป็น `{ code, message, data }` ดูหัวข้อถัดไป
- **ตัวตน:** ยังไม่มีหน้า Login แอปขอ session แบบไม่ระบุชื่อจาก `POST /api/session` แล้วแนบ `Authorization: Bearer <token>` กับทุก `/api/bills/*`
- **สิทธิ์:** เซิร์ฟเวอร์ตัดสินเองทั้งหมดตาม matrix ใน `shared/src/permissions.ts` แอปแค่แสดงตาม `permissions` ที่เซิร์ฟเวอร์ส่งกลับ
- **ngrok-free:** แอปส่ง header `ngrok-skip-browser-warning: 1` ทุกครั้ง ไม่งั้น ngrok ตอบเป็นหน้าเตือนแทน JSON
- **เงิน:** เป็นบาท ตัวเลขธรรมดา (`39`, `682.5`) ไม่ใช่สตางค์
- **ค่าที่อ่านไม่ได้:** เป็น `null` เสมอ ไม่เดา

## รูปแบบ response

ทุก response ที่เป็น JSON มีหน้าตาเดียวกัน (ยกเว้นไฟล์ที่ดาวน์โหลดจาก `/api/export`)

```json
{
  "code": "KT00000",
  "message": "ok",
  "data": {}
}
```

- `code`: `KT00000` แปลว่าสำเร็จ ค่าอื่นแปลว่าไม่สำเร็จ
- `message`: ตอนสำเร็จเป็น `"ok"` ตอนไม่สำเร็จเป็นข้อความภาษาไทยที่แสดงให้ผู้ใช้เห็นได้เลย
- `data`: object, array หรือ `null`
- HTTP status ยังตรงตามความหมาย (200, 400, 401, 403, 404…) จะเช็กอันไหนก็ได้
- แอปไม่แต่งข้อความเอง ใช้ `message` ตรง ๆ และข้อความตอนไม่มีสิทธิ์มากับ `permissions.denied` ยกเว้นตอนต่อเซิร์ฟเวอร์ไม่ได้ ซึ่งไม่มีใครส่งข้อความมาให้
- error 500 ส่งข้อความกลาง ๆ รายละเอียดจริงอยู่ใน log ของเซิร์ฟเวอร์
- รายการ code อยู่ที่ `shared/src/apiResponse.ts` (`API_CODE`) ทั้งเซิร์ฟเวอร์ แอป และเว็บใช้ชุดเดียวกัน

| code | HTTP | ความหมาย | data |
| --- | --- | --- | --- |
| `KT00000` | 200 | สำเร็จ | ผลลัพธ์ |
| `KT00001` | 202 | ขอเข้าห้องบิลแล้ว รอเจ้าของอนุมัติ | `{ "status": "pending" }` |
| `KT40000` | 400 | ข้อมูลที่ส่งมาไม่ถูกต้อง | `null` |
| `KT40001` | 400 | บิลไม่ผ่านการตรวจรูปแบบ | `{ "details": ["..."] }` |
| `KT40002` | 400 | ไม่ได้ส่งรูป ไม่ใช่รูป หรือรูปเสีย | `null` |
| `KT40003` | 400 | ไฟล์นำเข้าไม่ใช่ .xlsx / .csv | `null` |
| `KT40100` | 401 | ไม่มี token หรือ token ไม่ถูกต้อง ให้ขอ session ใหม่ | `null` |
| `KT40300` | 403 | ไม่มีสิทธิ์ | `{ "violations": [ { "object", "action", "message" } ] }` |
| `KT40301` | 403 | รอเจ้าของบิลอนุมัติ | `null` |
| `KT40302` | 403 | ไม่ได้อยู่ในห้องบิลนี้ | `null` |
| `KT40400` | 404 | ไม่พบ | `null` |
| `KT40401` | 404 | บิลถูกลบไปแล้ว แอปเอาสำเนาในเครื่องออก | `null` |
| `KT41300` | 413 | ไฟล์หรือรูปใหญ่เกิน | `null` |
| `KT42900` | 429 | สแกนถี่เกิน (30 รูปใน 10 นาทีต่อเน็ตหนึ่งวง) | `null` |
| `KT50000` | 500 | เซิร์ฟเวอร์ผิดพลาด | `null` |

ตัวอย่างตอนไม่สำเร็จ

```json
{
  "code": "KT40300",
  "message": "ลบได้เฉพาะคนที่เพิ่ม",
  "data": { "violations": [ { "object": "item", "action": "delete", "message": "ลบได้เฉพาะคนที่เพิ่ม" } ] }
}
```

---

## ระบบ

### `GET /api/health`

```json
// 200
{ "code": "KT00000", "message": "ok", "data": { "ok": true } }
```

### `GET /api/me` / `PUT /api/me` (ต้องมี token)

ชื่อเล่นของเรา เพื่อนกับเจ้าของบิลเห็นชื่อนี้ตอนขอเข้าบิล

```json
// PUT request
{ "name": "บี" }
// 200
{ "code": "KT00000", "message": "ok", "data": { "userId": "u_...", "name": "บี", "account": { "provider": "line", "name": "Bee", "picture": "https://..." } } }
// account = null ถ้ายังไม่เข้าระบบ (PUT ตอบแค่ userId กับ name)
// 400
{ "code": "KT40000", "message": "ชื่อต้องมี 1 ถึง 40 ตัวอักษร", "data": null }
```

### `POST /api/session`

ขอตัวตนใหม่ แอปเก็บ token ไว้ในเครื่อง (`khotan:session`) แล้วใช้ตลอด

```json
// 200
{
  "code": "KT00000",
  "message": "ok",
  "data": { "userId": "u_6f1c2b9e-...", "token": "u_6f1c2b9e-....Xk3J9..." }
}
```

### เข้าสู่ระบบ (ไม่บังคับ)

ทุกเครื่องเริ่มจาก session ของเครื่อง (`POST /api/session`) เข้าระบบสำเร็จแล้วได้ token ของบัญชีมาแทน
บิลและชื่อเล่นของเครื่องที่ยังไม่เคยเข้าระบบ ย้ายเข้าบัญชีให้ที่เซิร์ฟเวอร์ (เจ้าของบิล สมาชิก คนสร้างรายการ และ "นี่คือฉัน")

#### `GET /api/auth/providers`

ปุ่มไหนแสดงได้ (LINE / Google ต้องตั้งค่าใน `server/.env` ก่อน)

```json
{ "code": "KT00000", "message": "ok", "data": { "line": true, "google": false, "apple": true } }
```

#### `POST /api/auth/start` (ต้องมี token ของเครื่อง)

```json
// request: returnUrl ต้องขึ้นต้นด้วย exp://, exps:// หรือ khotan://
{ "provider": "line", "returnUrl": "exp://192.168.1.10:8081/--/auth" }
// 200: เปิด url นี้ในเบราว์เซอร์
{ "code": "KT00000", "message": "ok", "data": { "url": "https://access.line.me/oauth2/v2.1/authorize?..." } }
```

LINE / Google ส่งเบราว์เซอร์กลับมาที่ `GET /auth/:provider/callback` เซิร์ฟเวอร์แลก code กับ LINE / Google เอง (PKCE)
แล้วส่งต่อไปที่ `returnUrl?code=<รหัสใช้ครั้งเดียว>` หรือ `returnUrl?error=cancelled|failed`
รหัสนี้ใช้ได้ 2 นาที และใช้ได้เฉพาะเครื่องที่กดเริ่ม

#### `POST /api/auth/finish` (ต้องมี token ของเครื่องที่กดเริ่ม)

```json
// request
{ "code": "q1Zx..." }
// 200: ใช้ token นี้แทนของเดิม
{ "code": "KT00000", "message": "ok", "data": { "userId": "u_...", "token": "u_....sig", "name": "บี", "account": { "provider": "line", "name": "Bee", "picture": "https://..." } } }
// 400: รหัสหมดอายุ ใช้ไปแล้ว หรือไม่ใช่ของเครื่องนี้
{ "code": "KT40000", "message": "การเข้าสู่ระบบหมดเวลา ลองใหม่อีกครั้ง", "data": null }
```

#### `POST /api/auth/apple` (ต้องมี token ของเครื่อง)

แอปเข้าระบบกับ Apple ในเครื่อง แล้วส่ง identity token มาให้ตรวจ (ลายเซ็นกับกุญแจของ Apple, ผู้ออก, `aud` ใน `APPLE_AUDIENCES`, วันหมดอายุ)
Apple ให้ชื่อแค่ครั้งแรก แอปส่งมาใน `name`

```json
// request
{ "identityToken": "eyJraWQi...", "name": "บี" }
// 200: เหมือน /api/auth/finish
// 401
{ "code": "KT40100", "message": "Apple ยืนยันตัวตนไม่ผ่าน ลองใหม่อีกครั้ง", "data": null }
```

ออกจากระบบ: แอปลบ token ในเครื่องแล้วขอ session ใหม่ บิลหายจากเครื่อง แต่ยังอยู่ในบัญชี

---

## อ่านใบเสร็จ (OCR)

### `POST /api/ocr/base64` (แอปมือถือใช้อันนี้)

```json
// request
{ "image": "/9j/4AAQSkZJRg...", "mimeType": "image/jpeg" }
```

`image` เป็น base64 ล้วน หรือขึ้นต้นด้วย `data:image/jpeg;base64,` ก็ได้ รับได้ถึง 25 MB

เซิร์ฟเวอร์อ่านแบบคอลัมน์ก่อน ถ้าไม่เจอยอดรวม มีรายการไม่มีราคา หรือรวมแล้วไม่ตรง จะอ่านซ้ำแบบ sparse แล้วเลือกผลที่ดีกว่า (`ocr.mode` บอกว่าใช้แบบไหน) ข้อความที่อ่านได้ถูกเขียนไว้ที่ `server/.ocr-cache/last-ocr.txt` และ `last-ocr-sparse.txt`

```json
// 200
{
  "code": "KT00000",
  "message": "ok",
  "data": {
    "ocr": {
      "text": "...",
      "lines": [ { "text": "1 x ชาเขียวร้อน (รีฟิล)    39.00", "confidence": 86 } ],
      "confidence": 74,
      "langs": "tha+eng",
      "mode": "column",
      "provider": "tesseract",
      "cropped": true,
      "scanId": "s_1b2c3d4e-..."
    },
    "parsed": {
      "notReceipt": false,
      "restaurant": null,
      "date": "06/12/2026",
      "time": "15:18",
      "table": "2",
      "staff": "มาย นภัสสร",
      "guests": null,
      "itemCount": 7,
      "items": [
        {
          "code": "", "name": "ชาเขียวเย็น(รีฟิล)", "note": "",
          "qty": 1, "unitPrice": 39, "lineTotal": 39, "discount": null,
          "options": [], "confidence": 84, "uncertain": [], "raw": "1 x ชาเขียวเย็น(รีฟิล)    39.00"
        },
        {
          "code": "", "name": "หาโก้สไปซี่แซลมอน", "note": "",
          "qty": 1, "unitPrice": 158, "lineTotal": 158, "discount": null,
          "options": ["เพิ่มอโวคาโด้"], "confidence": 91, "uncertain": [], "raw": "..."
        }
      ],
      "subtotal":      { "value": null, "raw": null, "confidence": null },
      "serviceCharge": { "value": null, "raw": null, "confidence": null, "rate": null },
      "vat":           { "value": null, "raw": null, "confidence": null, "rate": null },
      "discount":      { "value": null, "raw": null, "confidence": null },
      "rounding":      { "value": null, "raw": null, "confidence": null },
      "total":         { "value": 682, "raw": "รวมทั้งสิ้น 682.00", "confidence": 87 },
      "unparsed": ["TAX INVOICE(ABB.)/RECEIPT", "เงินทอน 0.00"],
      "warnings": []
    }
  }
}
```

- `items[].uncertain`: ช่องที่ต้องให้คนตรวจ (`code`, `name`, `qty`, `lineTotal`) แอประบายสีชมพู
- `unparsed`: บรรทัดที่ไม่ใช่รายการ แอปแสดงพร้อมปุ่ม + ให้เพิ่มเอง
- `notReceipt: true`: รูปไม่ใช่ใบเสร็จ (`items` ว่าง, `unparsed` มีทุกบรรทัด)
- `warnings`: ข้อความให้ผู้ใช้อ่าน เช่น ยอดไม่ตรง หรือราคาที่แก้จากยอดรวม
- `items[].ocrName`: มีเมื่อชื่อถูกเปลี่ยนจากสิ่งที่เคยเรียนรู้ เป็นชื่อที่ OCR อ่านได้จริง
- `ocr.provider`: `tesseract` หรือ `google` / `ocr.mode`: `column`, `sparse` (Tesseract) หรือ `document` (Google)
- `ocr.cropped`: ตัดพื้นโต๊ะออกก่อนอ่านแล้ว
- `ocr.scanId`: ส่งกลับมาที่ `/api/ocr/feedback` หลังผู้ใช้ยืนยัน (เป็น `null` ถ้าปิดการเก็บรูป)
- ทั้งหมดนี้ทำงานยังไง ดู `docs/ocr.md`

```json
// 400 ไม่มี image, ไม่ใช่รูป หรือรูปเสีย
{ "code": "KT40002", "message": "รูปเสียหรือว่างเปล่า", "data": null }
```

### `POST /api/ocr` (เว็บใช้)

`multipart/form-data` ช่อง `image` (ไม่เกิน 15 MB) ตอบเหมือน `/api/ocr/base64`

### `POST /api/ocr/parse`

แยกรายการจากข้อความ ไม่ต้องใช้รูป ใช้ทดสอบตัวแยกรายการ

```json
// request
{ "text": "1 x ชาเขียวเย็น 39.00\n1 x โชยุราเมง 99.00\nรวมทั้งสิ้น 138.00" }
// 200
{ "code": "KT00000", "message": "ok", "data": { "parsed": { "...": "เหมือนข้างบน" } } }
```

### `POST /api/ocr/feedback` (ต้องมี token)

ส่งหลังผู้ใช้กด "ใช้รายการนี้" สอน OCR ว่าชื่อและราคาที่ถูกคืออะไร ใช้กับการสแกนครั้งต่อไป และเก็บเป็นข้อมูลเทรน

```json
// request
{
  "scanId": "s_1b2c3d4e-...",
  "items": [
    { "ocrName": "ขาเบียวเย็น(ร็ฟิล)", "name": "ชาเขียวเย็น (รีฟิล)", "qty": 1, "lineTotal": 39 },
    { "ocrName": "หาโก้กุงหวานอาเจนติน่า", "name": "ทาโก้กุ้งหวานอาเจนติน่า", "qty": 1, "lineTotal": 99 }
  ]
}
// 200 learned = จำนวนคำในความจำทั้งหมด, kept = เก็บเป็นข้อมูลเทรนแล้วไหม
{ "code": "KT00000", "message": "ok", "data": { "learned": 14, "kept": true } }
// 400
{ "code": "KT40000", "message": "items ต้องเป็นรายการ { ocrName, name, qty, lineTotal }", "data": null }
```

---

## นำเข้า / ส่งออก (ตาม Google Sheets ต้นแบบ)

### `POST /api/import`

`multipart/form-data` ช่อง `file` เป็น `.xlsx` หรือ `.csv` ตามชีตต้นแบบ

```json
// 200
{
  "code": "KT00000",
  "message": "ok",
  "data": {
    "bill": { "...": "Bill (ดูด้านล่าง)" },
    "issues": [ { "level": "warning", "message": "แถว 12 ไม่มีราคา", "row": 12 } ],
    "fileTotals": { "p_ann": 245.5, "p_bee": 180 }
  }
}
// 400
{ "code": "KT40003", "message": "รองรับเฉพาะไฟล์ .xlsx หรือ .csv", "data": null }
```

### `POST /api/export?format=xlsx|csv`

```json
// request
{ "bill": { "...": "Bill" } }
```

สำเร็จจะตอบเป็นไฟล์ ไม่ได้ห่อด้วย `{ code, message, data }` (`Content-Disposition: attachment`) `.xlsx` เป็นค่าเริ่มต้น ถ้าส่ง `format=csv` จะได้ CSV แบบ UTF-8 ถ้าไม่สำเร็จตอบ JSON ตามปกติ เช่น บิลไม่มีคนเลย

```json
// 400
{ "code": "KT40000", "message": "ต้องมีอย่างน้อย 1 คนก่อน export", "data": null }
```

---

## บิล (ต้องมี `Authorization: Bearer <token>`)

ทุก response ที่คืนบิล จะคืนสิทธิ์ของคนที่เรียกมาด้วย

```json
{ "code": "KT00000", "message": "ok", "data": { "bill": { "...": "Bill" }, "permissions": { "...": "BillPermissions" } } }
```

### โครงข้อมูล `Bill`

```json
{
  "id": "b_9k2...",
  "title": "ซูชิวันอาทิตย์",
  "restaurant": "AK Sushi",
  "date": "06/12/2026 15:18",
  "splitMode": "by-item",
  "matchStatedTotal": true,
  "people": [
    { "id": "p_ann", "name": "แอน", "userId": "u_6f1c...", "createdBy": "u_6f1c..." },
    { "id": "p_bee", "name": "บี", "createdBy": "u_6f1c..." }
  ],
  "receipts": [ { "id": "r1", "no": 1, "table": "2", "staff": "มาย", "statedTotal": 682, "createdBy": "u_6f1c..." } ],
  "items": [
    {
      "id": "i1", "receiptId": "r1", "code": "", "name": "ชาเขียวเย็น(รีฟิล)", "nameTh": "", "note": "",
      "qty": 1, "lineTotal": 39, "shares": { "p_ann": 1 }, "uncertain": [], "createdBy": "u_6f1c..."
    }
  ],
  "charges": [ { "id": "c1", "kind": "service", "label": "SC 10%", "amount": 62, "rate": 10, "split": "proportional", "receiptId": "r1" } ],
  "tipBy": { "p_ann": 10 },
  "ownerId": "u_6f1c...",
  "members": { "u_77ab...": "editor", "u_90cd...": "pending" },
  "createdAt": "2026-12-06T08:18:00.000Z",
  "updatedAt": "2026-12-06T08:25:12.000Z"
}
```

- `shares`: personId → กี่ส่วน (0 หรือไม่มี = ไม่ได้กิน)
- `createdBy`, `ownerId`, `members`: เซิร์ฟเวอร์เป็นคนใส่ ค่าที่แอปส่งมาจะถูกแทนที่
- `payerId`: คนออกเงิน (id ของคนในบิล) เจ้าของบิลเลือก
- `sentAt`: คนสร้างบิลเท่านั้นที่ตั้งได้ เพื่อนส่งยอดกับ QR ได้ (`permissions.bill.send`) หลังจากนั้น
- `paidAt`: คนออกเงินยืนยันว่าเงินเข้า (`permissions.bill.collector`) ถ้าคนออกเงินยังไม่ได้เข้าบิลในแอป เจ้าของบิลยืนยันแทน คนอื่นส่งค่านี้มา เซิร์ฟเวอร์ใช้ค่าเดิม
- `closedAt`: ปิดบิลแล้ว ปิดได้เมื่อยืนยันครบทุกคน หลังจากนั้นแก้อะไรไม่ได้และเปิดใหม่ไม่ได้ (ลบทั้งบิลได้เฉพาะคนสร้าง)
- `tipBy`: ของเดิม แอปไม่ให้ปัดเศษเพิ่มแล้ว บิลเก่าที่มียังคิดยอดเดิม เจ้าตัวเอาออกได้

### โครงข้อมูล `BillPermissions`

```json
{
  "userId": "u_6f1c...",
  "role": "owner",
  "bill": { "view": true, "edit": true, "delete": true, "manageMembers": true },
  "create": { "person": true, "receipt": true, "item": true, "charge": true },
  "people":   { "p_ann": { "edit": true, "delete": true, "claim": false, "tip": true } },
  "receipts": { "r1": { "edit": true, "delete": true } },
  "items":    { "i1": { "edit": true, "delete": true, "share": true } },
  "charges":  { "c1": { "edit": true, "delete": true } }
}
```

`role` เป็น `owner`, `editor`, `pending` หรือ `null` (ไม่ได้อยู่ในบิล)

### `GET /api/bills`

บิลที่เราเป็นเจ้าของหรือเป็น editor

```json
// 200
{ "code": "KT00000", "message": "ok", "data": [ { "...": "Bill" } ] }
```

### `GET /api/bills/:id`

```json
// 200
{ "code": "KT00000", "message": "ok", "data": { "bill": { }, "permissions": { } } }
// 403 ยังไม่ได้อยู่ในบิล
{ "code": "KT40302", "message": "คุณยังไม่ได้อยู่ในบิลนี้ หรือเจ้าของไม่ได้รับคำขอ ใส่รหัสเพื่อขอเข้าใหม่ได้", "data": null }
// 403 รออนุมัติ (ไม่เห็นอะไรของบิลเลย)
{ "code": "KT40301", "message": "รอเจ้าของบิลอนุมัติก่อนนะ", "data": null }
// 404
{ "code": "KT40400", "message": "ลิงก์อาจไม่ครบ ถ้าเพื่อนส่งรหัสมา ใส่รหัสเพื่อขอเข้าบิลได้", "data": null }
// 404 เคยมีแต่ถูกลบแล้ว (PUT ก็ตอบแบบนี้ บิลที่ลบแล้วจะไม่ถูกสร้างใหม่)
{ "code": "KT40401", "message": "บิลนี้ถูกลบไปแล้ว", "data": null }
```

### `PUT /api/bills/:id`

สร้างหรือแก้บิล ส่งบิลทั้งก้อน เซิร์ฟเวอร์เทียบกับของเดิมทีละอย่าง ถ้ามีอะไรที่ไม่มีสิทธิ์ จะปฏิเสธทั้งก้อน

ส่ง `base` (บิลจากเซิร์ฟเวอร์ก่อนเริ่มแก้) มาในก้อนเดียวกันได้ เซิร์ฟเวอร์จะเอาเฉพาะสิ่งที่เปลี่ยนจาก `base` ไปวางบนบิลล่าสุด คนอื่นที่แก้พร้อมกันจึงไม่หาย (`shared/src/merge.ts`) ไม่ส่งมา = ทับทั้งบิลแบบเดิม

```json
// request
{ "...": "Bill ทั้งก้อน" }
// 200
{ "code": "KT00000", "message": "ok", "data": { "bill": { }, "permissions": { } } }
// 400
{ "code": "KT40001", "message": "ข้อมูลบิลไม่ถูกต้อง", "data": { "details": ["people[] needs id and name"] } }
// 403
{
  "code": "KT40300",
  "message": "ลบได้เฉพาะคนที่เพิ่ม",
  "data": { "violations": [ { "object": "item", "action": "delete", "message": "ลบได้เฉพาะคนที่เพิ่ม" } ] }
}
```

แอปส่ง PUT ให้เองหลังแก้แต่ละครั้ง (หน่วงเวลาไว้นิดหนึ่ง) แล้วใช้บิลกับสิทธิ์ที่ตอบกลับมา

### `DELETE /api/bills/:id`

ลบได้เฉพาะคนสร้างบิล

```json
// 200
{ "code": "KT00000", "message": "ok", "data": null }
// 403
{ "code": "KT40300", "message": "ลบบิลได้เฉพาะคนที่สร้างบิล", "data": { "violations": [ "..." ] } }
```

### `DELETE /api/bills/:id/items/:itemId`

ลบรายการเดียว (เฉพาะคนที่เพิ่มรายการนั้น)

```json
// 200
{ "code": "KT00000", "message": "ok", "data": { "bill": { }, "permissions": { } } }
```

### `POST /api/bills/:id/join`

ขอเข้าห้องบิล

```json
// 202 รอเจ้าของอนุมัติ (ยังไม่ส่งข้อมูลบิล)
{ "code": "KT00001", "message": "ส่งคำขอแล้ว รอเจ้าของบิลอนุมัติ", "data": { "status": "pending", "billId": "b_..." } }
// 200 เป็นสมาชิกอยู่แล้ว
{ "code": "KT00000", "message": "ok", "data": { "status": "member", "billId": "b_...", "bill": { }, "permissions": { } } }
```

### `POST /api/join/:code`

ขอเข้าห้องบิลด้วยรหัสเชิญ 6 ตัว (ตอบแบบเดียวกับ `/api/bills/:id/join`) ระหว่างรออนุมัติ แอปถาม `GET /api/bills/:id` ทุก 4 วินาที ได้ 403 `KT40301` = ยังรอ, 200 = อนุมัติแล้ว, 403 `KT40302` = ถูกปฏิเสธ

```json
// 404
{ "code": "KT40400", "message": "ไม่พบรหัสนี้ ลองเช็กตัวอักษรอีกที", "data": null }
```

### `GET /api/link/:key`

หน้าที่ลิงก์ชวน (`/j/:key`) เปิดขึ้นมา คืน `{ billId, title, people, names, member, name }` โดย `names` คือชื่อในบิลที่ยังไม่มีใครเลือก `member` = อยู่ในบิลนี้แล้ว ลิงก์ผิดหรือเก่าไปได้ `KT40400`

### `POST /api/link/:key`

เข้าบิลด้วยลิงก์ ส่ง `{ "name": "บี" }` เข้าได้เลยไม่ต้องรออนุมัติ คืน `{ billId, bill, permissions }` ชื่อที่ว่างอยู่ในบิลจะเป็นของคนนั้น ไม่มีชื่อนั้นจะเพิ่มคนใหม่ ชื่อที่มีคนใช้แล้วได้ `KT40000`

`POST /api/bills/:id/invite` คืน `link` มาพร้อม `code` เอาสมาชิกออกจากบิลแล้วทั้งลิงก์และรหัสเดิมใช้ไม่ได้

### `POST /api/bills/:id/invite`

เจ้าของบิลเท่านั้น ได้รหัสเชิญของบิล (ขอซ้ำได้รหัสเดิม)

```json
{ "code": "KT00000", "message": "ok", "data": { "code": "K7QX2M" } }
```

### `GET /api/bills/:id/members`

คนในห้องบิลพร้อมชื่อ เจ้าของบิลเห็นคนที่รออนุมัติด้วย คนอื่นเห็นเฉพาะคนที่อยู่ในบิลแล้ว

```json
{ "code": "KT00000", "message": "ok", "data": [
  { "userId": "u_...", "role": "owner", "name": "ฝ้าย", "me": true },
  { "userId": "u_...", "role": "pending", "name": "บี", "me": false }
] }
```

### `PUT /api/bills/:id/members/:userId`

เจ้าของบิลเท่านั้น

```json
// request: อนุมัติ / ให้รอต่อ / เอาออก
{ "role": "editor" }
{ "role": "pending" }
{ "role": null }
// 200
{ "code": "KT00000", "message": "ok", "data": { "bill": { }, "permissions": { } } }
// 400
{ "code": "KT40000", "message": "role ต้องเป็น editor, pending หรือ null", "data": null }
```

---

## ยังไม่มี

- ร่างใบเสร็จ (เก็บในมือถือเครื่องเดียว ยังไม่ขึ้นเซิร์ฟเวอร์)
- ตรวจสลิปโอนเงิน (ตอนนี้คนออกเงินกด "ได้รับเงินแล้ว" เอง เก็บใน `bill.paidAt`)
