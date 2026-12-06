# OCR ฉลาดขึ้นได้ยังไง

อ่านใบเสร็จมี 4 ชั้น ทุกชั้นทำงานอยู่แล้ว ชั้น 3 กับ 4 ต้องเปิดเอง

```
รูปจากมือถือ
  → 1. ปรับรูป        ตัดพื้นโต๊ะ ขาวดำ เพิ่มความคม               (อัตโนมัติ)
  → 2. อ่านตัวหนังสือ  Tesseract (ฟรี ในเครื่อง) หรือ Google Vision  (ตั้งค่า)
  → 3. แยกรายการ      shared/src/receiptParser.ts                  (อัตโนมัติ)
  → 4. ใช้สิ่งที่จำได้  ชื่อที่เคยแก้ ราคาที่เคยยืนยัน                (อัตโนมัติ เก่งขึ้นตามการใช้)
  → หน้าตรวจในแอป → กด "ใช้รายการนี้" → ส่งสิ่งที่ผู้ใช้แก้กลับมาสอน (POST /api/ocr/feedback)
```

## 1. ปรับรูปก่อนอ่าน (`server/src/ocr.ts` → `prepare`)

- หากระดาษในรูป (ส่วนที่สว่างกว่าโต๊ะ) แล้วตัดพื้นโต๊ะออก ลายไม้ไม่ถูกอ่านเป็นตัวหนังสืออีก (`shared/src/paperCrop.ts`)
- ทำเป็นขาวดำ ยืดความต่างแสง ทำให้คม แล้วย่อขยายให้กว้าง 1200 ถึง 1800 px
- ถ้าหาระดาษไม่เจอ (เช่น ครอปมาชิดแล้ว) ใช้ทั้งรูป
- ปิดได้ด้วย `OCR_PREPROCESS=0`

## 2. จำจากที่ผู้ใช้แก้ (`shared/src/ocrMemory.ts`)

ทุกครั้งที่กด "ใช้รายการนี้" แอปส่งคู่ "ที่ OCR อ่าน → ที่ผู้ใช้เก็บไว้" มาให้เซิร์ฟเวอร์ จำไว้ใน `data/ocr-memory.json`

- **ชื่อ:** ครั้งหน้า OCR อ่านผิดแบบเดิม (หรือคล้ายกัน 80% ขึ้นไป) จะเปลี่ยนเป็นชื่อที่ถูกให้ ในแอปจะขึ้นว่า "หนูจำจากที่เคยแก้ไว้" ถ้ายืนยันชื่อนี้มาแค่ครั้งเดียว ยังเป็นสีชมพูให้ตรวจ ยืนยันตั้งแต่ 2 ครั้งขึ้นไปถือว่าเชื่อได้
- **ราคา:** ถ้าราคาที่อ่านได้ต่างจากราคาที่เคยยืนยันแค่เลขเดียวที่หน้าตาคล้ายกัน (89 กับ 99, 59 กับ 39) จะใช้ราคาที่เคยยืนยัน ขึ้นสีชมพู และบอกในข้อความเตือน
- ไม่แก้อะไรเงียบ ๆ ทุกช่องที่เปลี่ยนยังให้ผู้ใช้เห็นและแก้ได้
- ลบความจำทั้งหมด: ลบไฟล์ `data/ocr-memory.json`

## 3. เทรน Tesseract ด้วยใบเสร็จจริง

เซิร์ฟเวอร์เก็บรูปที่ปรับแล้วและบรรทัดที่อ่านได้ไว้ที่ `data/scans/<scanId>/` พอผู้ใช้กดยืนยัน จะได้ `confirmed.json` คือคำตอบที่ถูก (ปิดได้ด้วย `OCR_KEEP_SCANS=0`)

**ขั้นที่ 1: ทำข้อมูลเทรน**

```bash
npm run train:export -w @bill/server
# → server/data/training/ground-truth/<scan>_<n>.png + .gt.txt
```

ได้รูปบรรทัดละ 1 ไฟล์ คู่กับข้อความที่ถูก เอาเฉพาะบรรทัดที่มั่นใจว่าตรง (หาบรรทัดเจอ มีชื่อที่อ่านผิดอยู่ในบรรทัด และไม่มีเศษขยะรอบ ๆ) ควรมีอย่างน้อยหลักร้อยถึงพันบรรทัด ใบเสร็จหนึ่งใบได้ราว 5 ถึง 15 บรรทัด

**ขั้นที่ 2: เทรน** ใช้ [tesstrain](https://github.com/tesseract-ocr/tesstrain) เทรนต่อจากโมเดลไทยเดิม (ต้องมี Tesseract 5 กับ make, ใช้เวลาเป็นชั่วโมง)

```bash
git clone https://github.com/tesseract-ocr/tesstrain && cd tesstrain
mkdir -p data/tha_receipt-ground-truth
cp /path/to/food-bill-split/server/data/training/ground-truth/* data/tha_receipt-ground-truth/
# โมเดลตั้งต้นแบบ best (เทรนต่อได้)
mkdir -p usr/share/tessdata && curl -L -o usr/share/tessdata/tha.traineddata \
  https://github.com/tesseract-ocr/tessdata_best/raw/main/tha.traineddata
make training MODEL_NAME=tha_receipt START_MODEL=tha TESSDATA=usr/share/tessdata MAX_ITERATIONS=3000
# → data/tha_receipt.traineddata
```

**ขั้นที่ 3: ใช้โมเดลที่เทรน**

```bash
mkdir -p server/tessdata
cp tesstrain/data/tha_receipt.traineddata server/tessdata/
# ต้องมี eng ในโฟลเดอร์เดียวกันด้วย
curl -L -o server/tessdata/eng.traineddata https://github.com/tesseract-ocr/tessdata_fast/raw/main/eng.traineddata

cd server
OCR_LANG_PATH=./tessdata OCR_LANGS=tha_receipt+eng npm run dev
```

เทียบผลก่อนและหลังเทรน: ใช้ไฟล์ `last-ocr*.txt` จากใบเดิม หรือเพิ่มเป็นเทสต์ใน `shared/test/fixtures/` ถ้าแย่ลง กลับไปใช้ `OCR_LANGS=tha+eng` ได้ทันที

### โมเดลที่เทรนแล้ว (รอบที่ 1)

ใน repo มี `server/tessdata/tha_receipt.traineddata` เทรนจากใบเสร็จจริง 8 ใบ อ่านผิดลดจาก 42% เหลือ 37.5% ของตัวอักษร แต่บางใบยังแย่ลง จึงต้องเปิดเอง:

```bash
cd server
OCR_LANG_PATH=./tessdata OCR_LANGS=tha_receipt+eng npm run dev
```

รายละเอียดและตัวเลขอยู่ใน `training/README.md`

## 4. Google Cloud Vision (แม่นที่สุด)

อ่านภาษาไทยบนกระดาษความร้อนได้ดีกว่า Tesseract มาก และไม่ต้องเทรน

1. สร้างโปรเจกต์ใน Google Cloud แล้วเปิด Cloud Vision API
2. สร้าง API key (จำกัดให้ใช้ได้แค่ Cloud Vision API)
3. รันเซิร์ฟเวอร์พร้อมคีย์

```bash
cd server
GOOGLE_VISION_API_KEY=AIza... npm run dev
```

- `OCR_PROVIDER=auto` (ค่าเริ่มต้น): มีคีย์ใช้ Vision ไม่มีคีย์ใช้ Tesseract ถ้า Vision ล่มหรือคีย์ผิด จะใช้ Tesseract แทนเอง
- `OCR_PROVIDER=tesseract`: ใช้ Tesseract อย่างเดียวแม้จะมีคีย์
- ข้อความที่ Vision อ่านได้อยู่ใน `.ocr-cache/last-ocr-vision.txt`
- **ค่าใช้จ่าย:** คิดต่อรูป มีโควตาฟรีรายเดือน ดูราคาปัจจุบันในหน้า Cloud Vision pricing
- **ความเป็นส่วนตัว:** รูปใบเสร็จถูกส่งไปที่ Google

ชั้น 1 และ 4 (ปรับรูป และจำจากที่ผู้ใช้แก้) ใช้กับ Vision ด้วย
