# 🍱 ขอทาน — แอปหารค่าอาหาร

เว็บแอปหารค่าอาหาร ถ่ายรูปใบเสร็จแล้วให้ระบบอ่านด้วย OCR ในตัว (หรือกรอกเอง) ระบุว่าใครกินอะไร
แล้วคำนวณยอดของแต่ละคน รวม Service Charge / VAT / ส่วนลด และ import/export ไฟล์ในรูปแบบเดียวกับ
Google Sheets ต้นแบบ **“หารค่าข้าว” → ชีต “หารค่าอาหาร”**

- **Frontend:** React 19 + TypeScript + Vite (`client/`)
- **Backend:** Node.js + TypeScript + Express (`server/`) — OCR ด้วย Tesseract (tesseract.js), Excel ด้วย ExcelJS
- **Shared:** โมเดลข้อมูล, การคำนวณ, ตัวแยกข้อความใบเสร็จ, layout ของ template (`shared/`) ใช้ร่วมกันทั้งสองฝั่ง

## คำสั่งสั้น (รันที่โฟลเดอร์หลัก)

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run api` | หลังบ้านอย่างเดียว: เปิด Docker + ฐานข้อมูล + migration ให้เอง แล้วรันเซิร์ฟเวอร์ :3001 |
| `npm run dev` | หลังบ้าน + เว็บ (:5173) |
| `npm run app` | แอปมือถือ (Expo) ใช้ในวง Wi-Fi เดียวกัน |
| `npm run friends` | ให้เพื่อนเล่นจากที่ไหนก็ได้: ฐานข้อมูล + หลังบ้าน + ngrok (โดเมนจาก `PUBLIC_URL` ใน server/.env) + Expo tunnel |
| `npm run share` | เหมือน friends แต่ใช้ cloudflared (ลิงก์เปลี่ยนทุกครั้ง) |
| `npm run db` หรือ `npm run migrate` | เปิดฐานข้อมูลและรัน migration ที่ยังไม่ได้รัน |
| `npm run migration -- add_something` | สร้างไฟล์ migration ใหม่ใน server/db/migrations |
| `npm run rollback` | ย้อน migration ล่าสุด 1 ไฟล์ |
| `npm run backup` | สำรองทุกตารางลง server/data/backups/ |
| `npm run feedback` | ดาวรายสัปดาห์ + ความเห็นล่าสุดถึงนังหนู |
| `npm run psql` | เปิด psql เข้าฐานข้อมูลบนเครื่อง |
| `npm run db:stop` | ปิดฐานข้อมูล (ข้อมูลไม่หาย) |
| `npm test` / `npm run test:db` | เทสต์การคำนวณ / เทสต์ฐานข้อมูล (ใช้ khotan_test แยก) |
| `npm run bump` | เลขเวอร์ชัน +1 ก่อน commit ทุกครั้ง |

## แอปมือถือ (React Native + Expo) — `mobile/`

แอปหลักสำหรับผู้ใช้ ทำตาม wireframe v1 (3 สี, ไอคอน Lucide, น้องขอทาน companion) ใช้โค้ดคำนวณชุดเดียวกับเว็บผ่าน `../shared`

```bash
cd mobile
npm install
npx expo install --fix   # จัดเวอร์ชันแพ็กเกจให้ตรงกับ Expo SDK 58
cp .env.example .env      # ใส่ EXPO_PUBLIC_API_URL = ที่อยู่ server สำหรับ OCR
npx expo start            # สแกน QR ด้วย Expo Go หรือรันบน simulator
```

หน้าที่มีแล้ว: หน้าแรก (ครั้งแรก + บิลล่าสุด), บิล, เพิ่มคน, เพิ่ม/แก้รายการ, ใครกินรายการนี้, ค่าบริการ/ภาษี, สรุปยอด (น้องขอโดเนทในบับเบิล), สแกนใบเสร็จ (OCR ผ่าน server)
ข้อมูลเก็บในเครื่องด้วย AsyncStorage · ยังไม่มี: ห้องหารบิลออนไลน์, จ่ายเงิน/ตรวจสลิป, ใบรับเงิน, Login, export ไฟล์จากมือถือ

### ให้เพื่อนลองผ่าน Expo Go (ไม่ต้องอยู่ Wi-Fi เดียวกัน)

ต้องเปิดอุโมงค์ 2 อัน: อันแรกให้ตัวแอป (`--tunnel` ของ Expo) อันที่สองให้เซิร์ฟเวอร์ (cloudflared) คอมต้องเปิดค้างไว้ตอนเพื่อนใช้

ติดตั้ง cloudflared ครั้งเดียว:

| เครื่อง | คำสั่ง |
| --- | --- |
| Mac | `brew install cloudflared` |
| Windows | `winget install --id Cloudflare.cloudflared` (แล้วปิดเปิด terminal ใหม่) |
| Linux | ดาวน์โหลดจากหน้า releases ของ github.com/cloudflare/cloudflared |

เช็กว่าติดตั้งแล้ว: `cloudflared --version`

รันคำสั่งเดียวที่โฟลเดอร์หลัก (ติดตั้ง `npm install` ที่โฟลเดอร์หลักและใน `mobile/` ไว้ก่อน):

```bash
npm run share
```

สคริปต์ `scripts/share.mjs` จะรัน backend, เปิด cloudflared, เขียนลิงก์ลง `mobile/.env` ให้เอง (ค่าอื่นในไฟล์อยู่เหมือนเดิม) แล้วเปิด Expo แบบ `--tunnel` กด Ctrl+C ครั้งเดียวปิดทั้งหมด

มีโดเมน ngrok คงที่อยู่แล้ว (ลิงก์ไม่เปลี่ยน) ใช้ ngrok แทน cloudflared ได้:

```bash
NGROK_DOMAIN=xxxx.ngrok-free.dev npm run share
```

ถ้าอยากรันเองทีละหน้าต่าง:

```bash
npm run dev -w @bill/server                       # 1) เซิร์ฟเวอร์ ที่โฟลเดอร์หลัก
cloudflared tunnel --url http://localhost:3001    # 2) ได้ลิงก์ https://xxxx.trycloudflare.com
cd mobile && EXPO_PUBLIC_API_URL=https://xxxx.trycloudflare.com npx expo start --tunnel   # 3)
```

Windows PowerShell ข้อ 3: `$env:EXPO_PUBLIC_API_URL="https://xxxx.trycloudflare.com"; npx expo start --tunnel`

ส่ง QR หรือลิงก์ `exp://...` ให้เพื่อน (Android สแกนในแอป Expo Go, iPhone สแกนด้วยกล้อง) ลิงก์ trycloudflare เปลี่ยนทุกครั้งที่เปิดใหม่ ต้องแก้ข้อ 3 ตาม และบิลทั้งหมดเก็บอยู่บนคอมเรา ใช้ลองในกลุ่มเพื่อนเท่านั้น

### เวอร์ชัน

แอปกับเซิร์ฟเวอร์ใช้เลขเดียวกันจาก `shared/src/version.ts`
- แอป: แตะรูปโปรไฟล์มุมขวาบน ด้านล่างสุดบอกเวอร์ชันของแอป และบอกว่าเซิร์ฟเวอร์ตรงกันไหม
- เซิร์ฟเวอร์: พิมพ์ตอนเปิด `API ready on ... เวอร์ชัน 0.9.x` และตอบใน `GET /api/health`
- ก่อน commit ทุกครั้ง: `npm run bump` (เลขท้าย +1 และลงเวลา)

### ส่งแอปให้เพื่อนลอง (Android ไม่ต้องขึ้น Play Store)

ใช้ EAS Build ของ Expo (แผนฟรีพอ) build เป็นไฟล์ `.apk` แล้วส่งลิงก์ให้เพื่อนโหลดติดตั้งเอง

```bash
npm install -g eas-cli
cd mobile
eas login                     # บัญชี expo.dev (สมัครฟรี)
eas init                      # ครั้งแรกครั้งเดียว ผูกโปรเจกต์กับบัญชี
eas build -p android --profile friends
```

- build เสร็จได้ลิงก์กับ QR ส่งให้เพื่อน เปิดบนมือถือ Android แล้วกดติดตั้ง (เครื่องจะถามให้อนุญาตติดตั้งแอปจากแหล่งอื่นครั้งแรก)
- แอปนี้ต่อเซิร์ฟเวอร์ที่ `https://blanching-prevent-mulled.ngrok-free.dev` (ตั้งไว้ใน `eas.json`) คอมต้องเปิด `npm run dev` กับ ngrok ไว้ตอนเพื่อนใช้ จนกว่าจะ[ขึ้นคลาวด์](#ขึ้นคลาวด์-ใช้แอปได้โดยไม่ต้องเปิดคอม)
- แก้โค้ดแล้วอยากให้เพื่อนได้ของใหม่: build ใหม่แล้วส่งลิงก์ใหม่ ติดตั้งทับของเดิมได้ บิลในเครื่องไม่หาย
- เพื่อนที่ใช้ iPhone ใช้ Expo Go ไปก่อน (แจกแอปบน iPhone ต้องมีบัญชี Apple Developer)

## ขึ้นคลาวด์ (ใช้แอปได้โดยไม่ต้องเปิดคอม)

เซิร์ฟเวอร์อยู่บน Google Cloud Run ฐานข้อมูลอยู่บน Neon ทำครั้งแรกครั้งเดียว ใช้บัญชี Google ส่วนตัว บัญชีบริษัทมักห้ามเปิดเซิร์ฟเวอร์ให้คนนอกเรียก

1. **Neon** สมัครที่ [neon.com](https://neon.com) สร้างโปรเจกต์ region Singapore, Postgres 16 คัดลอก connection string โดยปิด "Connection pooling" (แบบ direct)
2. **Google Cloud** สร้างโปรเจกต์ที่ [console.cloud.google.com](https://console.cloud.google.com) ผูกบัตร (Billing) และตั้ง Budget alert ไว้ แล้วติดตั้ง [gcloud](https://cloud.google.com/sdk/docs/install)
   ```bash
   gcloud auth login
   gcloud config set project <PROJECT_ID>
   ```
3. `npm run cloud:init` ได้ไฟล์ `server/deploy/env.cloud.yaml` (เป็นความลับ ไม่ขึ้น git) วางลิงก์ของ Neon ที่ `DATABASE_URL`
4. `npm run cloud:migrate` สร้างตาราง (ต้องเปิด Docker Desktop)
5. ปิด `npm run dev` / `npm run friends` แล้ว `npm run db:up` กับ `npm run cloud:copy` คัดลอกข้อมูลจากคอมขึ้นไป ข้ามได้ถ้าอยากเริ่มใหม่ ข้อมูลในคอมไม่ถูกแก้
6. `npm run cloud:deploy` ขึ้นเซิร์ฟเวอร์ แล้วแก้ `mobile/eas.json` ให้ชี้ไปที่ใหม่ให้เอง
7. เพิ่ม Callback URL ใหม่ใน LINE Developers กับ Google (คำสั่งข้อ 6 พิมพ์ลิงก์ให้)
8. build แอปใหม่ `cd mobile && eas build -p android --profile friends` แล้วลงทับของเดิม บิลและการเข้าระบบไม่หาย

### เพื่อนเล่นผ่านเว็บ ไม่ต้องลงแอป

ในแอป: บิล > ดินสอ > ชวนเพื่อนเข้าบิล > **ส่งลิงก์ให้เพื่อน** เพื่อนแตะลิงก์ (`/j/...`) ใส่ชื่อ แล้วเข้าบิลได้เลย

- เว็บคือแอปตัวเดียวกัน (`mobile/`) build เป็นหน้าเว็บตอน `npm run cloud:deploy` อยู่ที่ `/app` เว็บเดิม (`client/`) ยังอยู่ที่ `/`
- ใครมีลิงก์ก็เข้าบิลนั้นได้โดยไม่ต้องอนุมัติ เห็นรายการ ยอด และพร้อมเพย์ของคนออกเงิน เอาใครออกจากบิลแล้วลิงก์เก่าใช้ไม่ได้ทันที
- ลองในคอม: `npm run build:app-web` แล้ว `npm run dev` เปิด `http://localhost:3001/app`

### ลองบน iPhone โดยไม่ต้องเปิดคอม (ฟรี)

ฝากตัวแอปไว้บนเซิร์ฟเวอร์ของ Expo แล้วเปิดด้วย Expo Go ต้องขึ้นคลาวด์ข้างบนให้เสร็จก่อน

```bash
cd mobile && npm install
npx eas-cli@latest login      # บัญชี expo.dev (สมัครฟรี)
npx eas-cli@latest init       # ครั้งแรกครั้งเดียว
cd .. && npm run app:publish
```

บน iPhone เข้าระบบใน Expo Go ด้วยบัญชีเดียวกัน แล้วเปิดลิงก์ `exp://...` ที่คำสั่งพิมพ์ให้ แก้โค้ดแอปแล้วรัน `npm run app:publish` ซ้ำ ลิงก์เดิมใช้ได้ตลอด

- ข้อมูลใน Expo Go อาจแยกจากตอนเปิดผ่านคอม เข้าระบบด้วย LINE / Google ในแอปก่อนย้าย แล้วเข้าบัญชีเดิมอีกครั้ง บิลจะตามมา
- Expo Go รองรับ SDK ได้ทีละรุ่น ถ้าอัปเดต Expo Go แล้วเปิดไม่ได้ ต้องอัปเกรด SDK ของแอปแล้ว publish ใหม่

ครั้งต่อไปที่แก้หลังบ้าน: `npm run cloud:migrate` (ถ้ามีไฟล์ migration ใหม่) แล้ว `npm run cloud:deploy`

- หลังย้ายแล้ว แอปรุ่นเก่ายังต่อ ngrok อยู่ ให้ทุกคนลงตัวใหม่ ไม่งั้นบิลจะแยกกันอยู่คนละที่
- ไม่มีคนใช้สักพักเซิร์ฟเวอร์จะหลับ ครั้งแรกที่เปิดแอปอาจรอหลายวินาที
- บนคลาวด์ไม่เก็บรูปใบเสร็จไว้เทรน OCR (`OCR_KEEP_SCANS=0`) รูปในมือถือไม่เกี่ยว ยังอยู่เหมือนเดิม
- build ไม่ผ่านเพราะสิทธิ์ (`PERMISSION_DENIED` ตอน Cloud Build): ให้ role `Cloud Run Builder` กับ service account ที่ข้อความบอก ที่หน้า IAM

## เริ่มใช้งาน (เว็บ + เซิร์ฟเวอร์)

ต้องใช้ Node.js 22.18 ขึ้นไป

ต้องมี Docker สำหรับฐานข้อมูล (Postgres 16 ตั้งแบบเดียวกับ planvel-api)

```bash
npm install
npm run dev          # เปิด Docker ให้เองถ้ายังไม่เปิด, เปิด Postgres ที่ localhost:5435, รัน migration ที่ยังไม่ได้รัน
                     # แล้วเปิด API http://localhost:3001 + เว็บ http://localhost:5173
npm run db:up        # (หรือ make db-up) เปิดเฉพาะฐานข้อมูล ข้อมูลอยู่ใน volume khotan-pgdata ปิดแล้วไม่หาย
```

### ฐานข้อมูล

- ทุกตารางขึ้นต้นด้วย `kt_` โครงทั้งหมดดูได้ที่ `server/db/schema.sql` (dbmate เขียนให้ตอน `make migrate`)
- แก้ตาราง: `make migration name=add_something` แล้วเขียนทั้ง `migrate:up` และ `migrate:down` ไฟล์ที่ push แล้วห้ามแก้ ให้สร้างไฟล์ใหม่
- เซิร์ฟเวอร์ไม่สร้างตารางเอง ถ้ายังไม่ได้ `make migrate` จะไม่ยอมเริ่มและบอกว่าไฟล์ไหนยังไม่ได้รัน
- เปิดครั้งแรกกับฐานข้อมูลว่าง เซิร์ฟเวอร์ย้ายข้อมูลเดิมจาก `server/data/*.json` เข้าเอง สำเนาไฟล์เดิมไว้ที่ `server/data/backup-json-<เวลา>/` (ไฟล์เดิมไม่ถูกลบ)
- เงินเก็บเป็นสตางค์ (`*_satang`)
- `make help` ดูคำสั่งทั้งหมด: `db-backup` (ทุกตารางลง `server/data/backups/`), `rollback`, `db-reset` (ลบข้อมูลบนเครื่อง สำรองก่อนเสมอ), `test-all` (เทสต์กับฐานข้อมูลแยก `khotan_test`), `psql`, `migrate-remote env=sit` (Neon)
- ดูดาวและความเห็นถึงนังหนู: `npm run feedback -w @bill/server`

Production:

```bash
npm run build        # build หน้าเว็บไปที่ client/dist
npm start            # เซิร์ฟเวอร์ตัวเดียวเสิร์ฟทั้ง API และหน้าเว็บที่ :3001
```

หรือใช้ Docker: `docker build -t food-bill-split . && docker run -p 3001:3001 -e DATABASE_URL=... food-bill-split`

คำสั่งอื่น: `npm test` (ทดสอบการคำนวณ / import / export / ตัวอ่านใบเสร็จ), `npm run typecheck`

### ตัวแปรแวดล้อม (server)

| ตัวแปร | ค่าเริ่มต้น | ความหมาย |
| --- | --- | --- |
| `PORT` | `3001` | พอร์ตของ API |
| `OCR_LANGS` | `tha+eng` | ภาษาหลักที่ OCR อ่าน |
| `OCR_FALLBACK_LANGS` | `jpn+eng,kor+eng,chi_sim+eng,vie+eng` | ใบเสร็จต่างประเทศ: ถ้าอ่านภาษาหลักแล้วไม่ใช่ไทยและยอดไม่ตรง ลองชุดภาษาเหล่านี้ทีละชุด (ไฟล์ภาษาโหลดจากเน็ตครั้งแรกที่ใช้) ใส่ว่างเพื่อปิด |
| `OCR_CACHE_DIR` | `.ocr-cache` | ที่เก็บไฟล์ภาษาของ Tesseract (ดาวน์โหลดอัตโนมัติครั้งแรก ต้องต่ออินเทอร์เน็ต) |
| `DATABASE_URL` | (ต้องตั้ง) | Postgres ที่เก็บข้อมูลทั้งหมด ดู `server/.env.example` |
| `DATA_DIR` | `data` | รูปที่สแกน (`scans/`), สำเนาสำรอง (`backups/`) และไฟล์ JSON เดิมก่อนย้ายเข้าฐานข้อมูล |
| `OCR_PROVIDER` | `auto` | `auto` = ใช้ Google Vision ถ้ามีคีย์ ไม่มีก็ใช้ Tesseract, `google`, `tesseract` |
| `GOOGLE_VISION_CREDENTIALS` | ไม่มี | `adc` = ใช้การล็อกอิน `gcloud auth application-default login` ในคอมนี้ (ตั้ง quota project ด้วย `gcloud auth application-default set-quota-project <id>`) หรือ path ของไฟล์ JSON ของ service account เช่น `./google-vision.json` ใช้แทน API key ได้ |
| `GOOGLE_VISION_API_KEY` | ไม่มี | คีย์ Google Cloud Vision (อ่านไทยแม่นกว่ามาก ฟรีเดือนละ 1,000 รูป เกินจากนั้นคิดเงินต่อรูป) |
| `OCR_VISION_MONTHLY_LIMIT` | `950` | ใช้ Vision ได้กี่รูปต่อเดือน เกินแล้วใช้ Tesseract จนถึงเดือนหน้า (นับในตาราง `kt_vision_usage`) `0` = ไม่จำกัด |
| `OCR_LANG_PATH` | ไม่มี | โฟลเดอร์ `.traineddata` ที่เทรนเอง (ดู docs/ocr.md) |
| `OCR_PREPROCESS` | `1` | `0` = ไม่ตัดพื้นโต๊ะและไม่ปรับรูปก่อนอ่าน |
| `OCR_KEEP_SCANS` | `1` | `0` = ไม่เก็บรูปที่สแกนไว้เทรน (ยังจำคำที่แก้อยู่) |
| `OCR_DEBUG` | `1` | `0` = ไม่เขียนข้อความที่อ่านได้ลง `.ocr-cache/last-ocr*.txt` |
| `PUBLIC_URL` | ไม่มี | ที่อยู่ https ของ server ที่เบราว์เซอร์เข้าถึงได้ เช่น ลิงก์ ngrok ใช้ทำที่อยู่กลับหลังเข้าสู่ระบบด้วย LINE / Google |
| `LINE_CHANNEL_ID` / `LINE_CHANNEL_SECRET` | ไม่มี | LINE Login channel ไม่ใส่ = ไม่มีปุ่ม LINE |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | ไม่มี | Google OAuth client แบบ Web application ไม่ใส่ = ไม่มีปุ่ม Google |
| `APPLE_AUDIENCES` | `host.exp.Exponent,com.mpcndr.khotan` | ใครออก token Apple ให้ได้บ้าง (Expo Go กับแอปที่ build เอง) |
| `SESSION_SECRET` | สุ่มเก็บใน `data/session-secret` | กุญแจเซ็น token ของเครื่องและบัญชี |

server อ่านค่าจาก `server/.env` เอง (ดูตัวอย่างใน `server/.env.example`)

### เข้าสู่ระบบ (ไม่บังคับ)

ไม่เข้าระบบก็ใช้ได้ทุกอย่าง บิลผูกกับเครื่อง เข้าระบบแล้วบิลผูกกับบัญชี เปลี่ยนเครื่องก็ไม่หาย
ครั้งแรกที่เข้าระบบ บัญชีใช้ตัวตนของเครื่องนั้นต่อ บิลกับชื่อเล่นเดิมอยู่ครบ เข้าจากเครื่องที่สองที่มีบิลอยู่แล้ว บิลของเครื่องนั้นย้ายเข้าบัญชีให้

ทุกเจ้าใช้ที่อยู่กลับ `<PUBLIC_URL>/auth/<line|google>/callback`

- **LINE:** [developers.line.biz](https://developers.line.biz) สร้าง Provider แล้วสร้าง channel แบบ LINE Login (App types: Web app) ใส่ Callback URL `https://<ngrok>/auth/line/callback` เอา Channel ID กับ Channel secret ใส่ `server/.env` ระหว่างที่ channel ยังเป็น Developing มีแค่คนที่เพิ่มเป็น Tester ใน channel ที่เข้าได้ กด Publish เมื่อพร้อมให้ทุกคนใช้
- **Google:** [console.cloud.google.com](https://console.cloud.google.com) APIs & Services ตั้ง OAuth consent screen (External) แล้วสร้าง Credentials แบบ OAuth client ID ชนิด Web application ใส่ Authorized redirect URI `https://<ngrok>/auth/google/callback` ระหว่างที่แอปยังเป็น Testing ต้องเพิ่มอีเมลเพื่อนเป็น Test users
- **Apple:** ไม่ต้องตั้งค่าอะไรสำหรับ Expo Go บน iPhone ปุ่มขึ้นเฉพาะ iPhone ถ้าจะ build แอปขึ้น App Store ต้องเปิด Sign in with Apple ใน Apple Developer (มีค่าสมาชิกรายปี)

ngrok แบบฟรีจะขึ้นหน้าเตือนก่อนเข้าลิงก์ครั้งแรกตอนกลับจาก LINE / Google กด Visit Site แล้วจะไปต่อเอง

## ฟีเจอร์

1. **สแกนใบเสร็จ (OCR ในตัว)** — ถ่ายรูปจากกล้องมือถือหรืออัปโหลดรูป เบราว์เซอร์ปรับภาพเป็นขาวดำ + เพิ่มคอนทราสต์
   แล้วส่งให้เซิร์ฟเวอร์อ่านด้วย Tesseract จากนั้นแยกเป็น รหัส / ชื่อรายการ / ตัวเลือก / จำนวน / ราคา
   และ Subtotal, Service Charge, VAT, ส่วนลด, Total, โต๊ะ, พนักงาน, วันที่
2. **ตรวจทานก่อนบันทึก** — ทุกค่าที่อ่านไม่ได้หรือความมั่นใจต่ำจะ **เว้นว่างและไฮไลต์สีส้ม** ไม่เดาค่าให้
   (เช่น ใบเสร็จไม่พิมพ์จำนวน → ช่องจำนวนว่าง) มีคำเตือนเมื่อผลรวมรายการไม่ตรงกับ Subtotal / Total
   แก้ข้อความดิบแล้วให้อ่านใหม่ได้ และเพิ่มรายการที่ OCR ตกหล่นได้
3. **กรอกเอง** — เพิ่ม/แก้/ลบ/เรียงรายการ, หลายใบเสร็จในบิลเดียว, ค่าบริการ/ภาษี/ส่วนลด/ค่าอื่น
   และปุ่มคำนวณ SC 10% + VAT 7% อัตโนมัติ (VAT คิดจากค่าอาหาร + SC แยกตามใบเสร็จ)
4. **หารบิล** — ตามรายการ (ใส่จำนวนส่วนที่แต่ละคนกิน แชร์ได้ เช่น 0.5, 1.5) หรือหารเท่ากันทุกคน
   ค่าบริการแต่ละรายการเลือกได้ว่าจะ “หารเท่ากัน” (แบบ template) หรือ “ตามสัดส่วนที่กิน”
5. **ผลรวมตรงยอดเสมอ** — ปัดเป็นสตางค์ด้วยวิธี largest remainder ผลรวมของทุกคนเท่ากับยอดบิลพอดี
   ถ้ายอดที่คำนวณต่างจากยอดที่พิมพ์ในใบเสร็จเล็กน้อย (≤ 1 ฿ + 1 ฿ ต่อใบเสร็จ) จะเฉลี่ยส่วนต่างเป็น
   “ปัดเศษ” และแสดงให้เห็นชัด ถ้าต่างมากกว่านั้นจะเตือนให้ตรวจแทนการปัดทิ้ง
6. **Import** `.xlsx` / `.csv` ที่ดาวน์โหลดจาก Google Sheets ต้นแบบ — ตรวจค่าที่หาย/ผิดรูปแบบ แสดงตัวอย่าง
   และเทียบยอดที่คำนวณใหม่กับยอดในไฟล์ก่อนกดยืนยัน
7. **Export** `.xlsx` (มีสูตรและสีตาม template เปิดใน Google Sheets ได้) และ `.csv`
8. **บันทึกบิล** ไว้ที่เซิร์ฟเวอร์ และร่างล่าสุดเก็บใน `localStorage` อัตโนมัติ
9. ใช้ได้ทั้งมือถือและเดสก์ท็อป

## 🥣 ขอทานขอโดเนท

ใช้ฟรี แต่พอผู้ใช้ทำงานเสร็จ (ดาวน์โหลด Excel/CSV หรือกดคัดลอกสรุปยอด) น้องขอทานสาว “จนแต่รวย” จะโผล่มาขอโดเนท

1. ขอดี ๆ ตาแป๋ว → ตอบ **ไม่**
2. ร้องไห้น้ำตาไหลเป็นสาย อ้อนว่า 10 บาทก็ได้ → ตอบ **ไม่**
3. เบะปาก บีบน้ำตา → ตอบ **ไม่**
4. ยอมแพ้ โบกผ้าเช็ดหน้า → ถึงจะปิดได้

ระหว่างนั้นกดนอกกล่องหรือกด Esc ก็ปิดไม่ได้ (นับเป็นการตอบ “ไม่” แทน 😆) ถ้ากด “ได้สิ” จะดีใจกระโดด แล้วโชว์ช่องทางโดเนท

ภาพตัวละครตอนนี้เป็น wireframe — วางภาพจริงที่ `client/public/beggar/` ตามบรีฟใน [`client/public/beggar/README.md`](client/public/beggar/README.md)
ขอไม่ถี่กว่า 10 นาทีครั้ง และถ้าโดเนทแล้วจะไม่ขออีก 30 วัน มีปุ่ม 🥣 โดเนท บนแถบด้านบนให้กดเองได้ด้วย

ตั้งค่าช่องทางโดเนท: คัดลอก `client/.env.example` เป็น `client/.env` แล้วใส่ QR (`client/public/donate-qr.png`), ข้อความพร้อมเพย์ หรือ ลิงก์

## รูปแบบไฟล์ (ตาม Google Sheets ต้นแบบ)

N = จำนวนคน (ตัวอย่างด้านล่างคือ 6 คน → คอลัมน์ I–N, O–T, U) แถว 1–7 ถูก freeze

| แถว / คอลัมน์ | เนื้อหา |
| --- | --- |
| แถว 1 (A:U) | `ชื่อบิล — ร้าน X  \|  วันที่  \|  รวม R ใบเสร็จ  \|  หารค่าอาหาร N คน` |
| แถว 2 A:H | `ใบเสร็จ 1: โต๊ะ B1  พนักงาน: Orawan  ยอด 8,307 ฿     \|     ใบเสร็จ 2: …` |
| แถว 2 I:U | สรุปรวมค่าอาหาร / Service Charge / VAT / ต่อคน / รวมทั้งสิ้น |
| แถว 4 | I..N ชื่อคน (ช่องสีส้ม), O..T `=I4`…, U `เช็ค` |
| แถว 6 | `ใบ, รหัส, รายการ (ญี่ปุ่น), คำแปล (ไทย), ตัวเลือก / หมายเหตุ, รวม (ชิ้น), ราคา / หน่วย, ราคารวม ฿` |
| แถว 8+ | A `#1`, B–E ข้อความ, F จำนวน, **G `=IF(SUM(I:N)=0,"",H/SUM(I:N))`** (ราคาต่อ 1 ส่วนที่กิน), H ราคารวม, I..N จำนวนที่แต่ละคนกิน (ช่องเหลือง), O..T `=IF(I=0,"",I*G)`, U เช็ค `/` หรือ `X` |
| คั่นใบเสร็จ | `── ใบเสร็จที่ 2  (โต๊ะ 81) ───…` |
| สรุป | `ยอดค่าอาหารรวม (ตามที่กิน)` (`=SUM(O8:O…)`), แถวค่าบริการแต่ละประเภท (ค่าต่อคน), `💳 รวมทั้งสิ้นที่ต้องจ่าย (฿)`, แถวเช็ค `✅ ผลรวมถูกต้อง` |

สิ่งที่แอปเพิ่มเฉพาะเมื่อจำเป็น (ไม่เปลี่ยนโครงสร้างคอลัมน์): แถว “ส่วนลด” / ค่าอื่น ๆ และแถว “ปัดเศษ” ในส่วนสรุป
และสูตรเช็คคอลัมน์ U ใช้ `ROUND` เพื่อไม่ให้ขึ้น `X` เพราะทศนิยมลอยตัว (เช่น 152 ÷ 3)

ไฟล์ตัวอย่างจากชีตต้นแบบอยู่ที่ `shared/test/fixtures/template.csv` และมีเทสต์ยืนยันว่า import แล้วได้ยอดรายคน
ตรงกับในชีต (ฝ้าย 948.65, ปราง 908.48, …) และ export → import กลับได้ข้อมูลเดิม

## API

| Method | Path | ใช้ทำอะไร |
| --- | --- | --- |
| `POST` | `/api/ocr` | multipart `image` → `{ ocr, parsed }` |
| `POST` | `/api/ocr/base64` | `{ image: base64, mimeType }` → เหมือน `/api/ocr` (ใช้กับแอปมือถือ) |
| `POST` | `/api/ocr/parse` | `{ text }` → แยกข้อความที่แก้ด้วยมือใหม่ |
| `POST` | `/api/import` | multipart `file` (.xlsx/.csv) → `{ bill, issues, fileTotals }` |
| `POST` | `/api/export?format=xlsx\|csv` | `{ bill }` → ไฟล์ |
| `GET/PUT/DELETE` | `/api/bills[/:id]` | บิลที่บันทึกไว้ |

## โครงสร้างโปรเจกต์

```
shared/src/   types, money (ปัดเศษ), split (คำนวณ), receiptParser (OCR → ข้อมูล), template (import/export), csv
server/src/   index (Express routes), ocr (Tesseract), excel (ExcelJS), store (JSON file), validate
client/src/   App, components (People/Items/Charges/Summary/OCR/Import/Saved), imagePrep (ปรับภาพ), api
```
