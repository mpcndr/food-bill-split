# ขอทาน Backend API

Express 5 ที่ `server/` พอร์ต 3001 (ตั้งด้วย `PORT`) ทุก endpoint อยู่ใต้ `/api` รับและตอบ JSON เป็น UTF-8

- **ตัวตน:** ยังไม่มีหน้า Login แอปขอ session แบบไม่ระบุชื่อจาก `POST /api/session` แล้วแนบ `Authorization: Bearer <token>` กับทุก `/api/bills/*`
- **สิทธิ์:** เซิร์ฟเวอร์ตัดสินเองทั้งหมดตาม matrix ใน `shared/src/permissions.ts` แอปแค่แสดงตาม `permissions` ที่เซิร์ฟเวอร์ส่งกลับ
- **ngrok-free:** แอปส่ง header `ngrok-skip-browser-warning: 1` ทุกครั้ง ไม่งั้น ngrok ตอบเป็นหน้าเตือนแทน JSON
- **เงิน:** เป็นบาท ตัวเลขธรรมดา (`39`, `682.5`) ไม่ใช่สตางค์
- **ค่าที่อ่านไม่ได้:** เป็น `null` เสมอ ไม่เดา

## Error

ทุก error ตอบรูปแบบเดียวกัน

```json
{ "error": "ข้อความภาษาไทยสำหรับแสดงผู้ใช้", "details": ["..."], "violations": [ { "object": "item", "action": "delete", "message": "ลบได้เฉพาะคนที่เพิ่ม" } ] }
```

| Status | ความหมาย |
| --- | --- |
| 400 | ข้อมูลไม่ถูกต้อง (`details` บอกว่าช่องไหน) |
| 401 | ไม่มี token หรือ token ไม่ถูกต้อง |
| 403 | ไม่มีสิทธิ์ (`violations` บอกว่าทำอะไรไม่ได้) หรือรออนุมัติ (`pending: true`) |
| 404 | ไม่พบบิล |
| 500 | เซิร์ฟเวอร์พัง |

---

## ระบบ

### `GET /api/health`

```json
// 200
{ "ok": true }
```

### `POST /api/session`

ขอตัวตนใหม่ แอปเก็บ token ไว้ในเครื่อง (`khotan:session`) แล้วใช้ตลอด

```json
// 200
{ "userId": "u_6f1c2b9e-...", "token": "u_6f1c2b9e-....Xk3J9..." }
```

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
  "ocr": {
    "text": "...",
    "lines": [ { "text": "1 x ชาเขียวร้อน (รีฟิล)    39.00", "confidence": 86 } ],
    "confidence": 74,
    "langs": "tha+eng",
    "mode": "column"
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
```

- `items[].uncertain`: ช่องที่ต้องให้คนตรวจ (`code`, `name`, `qty`, `lineTotal`) แอประบายสีชมพู
- `unparsed`: บรรทัดที่ไม่ใช่รายการ แอปแสดงพร้อมปุ่ม + ให้เพิ่มเอง
- `notReceipt: true`: รูปไม่ใช่ใบเสร็จ (`items` ว่าง, `unparsed` มีทุกบรรทัด)
- `warnings`: ข้อความให้ผู้ใช้อ่าน เช่น ยอดไม่ตรง หรือราคาที่แก้จากยอดรวม

| Status | เมื่อไหร่ |
| --- | --- |
| 400 | ไม่มี `image`, ไม่ใช่รูป หรือรูปเสีย |

### `POST /api/ocr` (เว็บใช้)

`multipart/form-data` ช่อง `image` (ไม่เกิน 15 MB) ตอบเหมือน `/api/ocr/base64`

### `POST /api/ocr/parse`

แยกรายการจากข้อความ ไม่ต้องใช้รูป ใช้ทดสอบตัวแยกรายการ

```json
// request
{ "text": "1 x ชาเขียวเย็น 39.00\n1 x โชยุราเมง 99.00\nรวมทั้งสิ้น 138.00" }
// 200
{ "parsed": { "...": "เหมือนข้างบน" } }
```

---

## นำเข้า / ส่งออก (ตาม Google Sheets ต้นแบบ)

### `POST /api/import`

`multipart/form-data` ช่อง `file` เป็น `.xlsx` หรือ `.csv` ตามชีตต้นแบบ

```json
// 200
{
  "bill": { "...": "Bill (ดูด้านล่าง)" },
  "issues": [ { "level": "warning", "message": "แถว 12 ไม่มีราคา", "row": 12 } ],
  "fileTotals": { "p_ann": 245.5, "p_bee": 180 }
}
```

### `POST /api/export?format=xlsx|csv`

```json
// request
{ "bill": { "...": "Bill" } }
```

ตอบเป็นไฟล์ (`Content-Disposition: attachment`) `.xlsx` เป็นค่าเริ่มต้น ถ้าส่ง `format=csv` จะได้ CSV แบบ UTF-8 ถ้าบิลไม่มีคนเลยตอบ 400

---

## บิล (ต้องมี `Authorization: Bearer <token>`)

ทุก response ที่คืนบิล จะคืนสิทธิ์ของคนที่เรียกมาด้วย

```json
{ "bill": { "...": "Bill" }, "permissions": { "...": "BillPermissions" } }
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
- `tipBy`: ปัดเศษให้น้องมอมๆ เจ้าตัวกดเองเท่านั้น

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
[ { "...": "Bill" } ]
```

### `GET /api/bills/:id`

```json
// 200
{ "bill": { }, "permissions": { } }
// 403 ยังไม่ได้อยู่ในบิล
{ "error": "คุณไม่ได้อยู่ในบิลนี้ ขอเข้าร่วมก่อน" }
// 403 รออนุมัติ (ไม่เห็นอะไรของบิลเลย)
{ "error": "รอเจ้าของบิลอนุมัติก่อนนะ", "pending": true }
```

### `PUT /api/bills/:id`

สร้างหรือแก้บิล ส่งบิลทั้งก้อน เซิร์ฟเวอร์เทียบกับของเดิมทีละอย่าง ถ้ามีอะไรที่ไม่มีสิทธิ์ จะปฏิเสธทั้งก้อน

```json
// request
{ "...": "Bill ทั้งก้อน" }
// 200
{ "bill": { }, "permissions": { } }
// 400
{ "error": "ข้อมูลบิลไม่ถูกต้อง", "details": ["people[] needs id and name"] }
// 403
{ "error": "ลบได้เฉพาะคนที่เพิ่ม", "violations": [ { "object": "item", "action": "delete", "message": "ลบได้เฉพาะคนที่เพิ่ม" } ] }
```

แอปส่ง PUT ให้เองหลังแก้แต่ละครั้ง (หน่วงเวลาไว้นิดหนึ่ง) แล้วใช้บิลกับสิทธิ์ที่ตอบกลับมา

### `DELETE /api/bills/:id`

ลบได้เฉพาะคนสร้างบิล

```
204 (ไม่มี body)
403 { "error": "ลบบิลได้เฉพาะคนที่สร้างบิล", "violations": [...] }
```

### `DELETE /api/bills/:id/items/:itemId`

ลบรายการเดียว (เฉพาะคนที่เพิ่มรายการนั้น)

```json
// 200
{ "bill": { }, "permissions": { } }
```

### `POST /api/bills/:id/join`

ขอเข้าห้องบิล

```json
// 202 รอเจ้าของอนุมัติ (ยังไม่ส่งข้อมูลบิล)
{ "status": "pending" }
// 200 เป็นสมาชิกอยู่แล้ว
{ "status": "member", "bill": { }, "permissions": { } }
```

### `PUT /api/bills/:id/members/:userId`

เจ้าของบิลเท่านั้น

```json
// request: อนุมัติ / ให้รอต่อ / เอาออก
{ "role": "editor" }
{ "role": "pending" }
{ "role": null }
// 200
{ "bill": { }, "permissions": { } }
// 400
{ "error": "role ต้องเป็น editor, pending หรือ null" }
```

---

## ยังไม่มี

- Login จริง (ตอนนี้เป็น session ไม่ระบุชื่อ)
- รายชื่อคนที่รออนุมัติพร้อมชื่อที่อ่านได้ (ตอนนี้มีแค่ userId ใน `members`)
- ร่างใบเสร็จ (เก็บในมือถือเครื่องเดียว ยังไม่ขึ้นเซิร์ฟเวอร์)
- ตรวจสลิปโอนเงิน
