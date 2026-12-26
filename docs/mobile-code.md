# โค้ดแอปมือถือจัดยังไง

- `mobile/app/`: หน้า (expo-router) แค่ประกอบส่วนต่าง ๆ เข้าด้วยกัน
- `mobile/src/components/ui/`: ของกลางที่ทุกหน้าใช้ แก้ที่นี่แล้วเปลี่ยนทั้งแอป import จาก `components/ui` ที่เดียว
  - `Screen` `Header` `BottomBar` `OffScreen` / `Button` `IconButton` `TextButton` `DeleteButton` / `Field` `MoneyField`
  - `Segmented` `Stepper` `NumberStepper` `Switch` `ChoiceChip` `CheckDot` / `Avatar` `AvatarStack`
  - `Card` `Notice` `WaitNote` `SectionTitle` `IconTile` `Pill` / `CardRow` `GroupRow` / `BottomSheet`
- `mobile/src/components/{home,bill,summary,scan}/`: ส่วนย่อยของหน้านั้น ใช้หน้าเดียว
- `mobile/src/bill/`: hook ของบิลที่เปิดอยู่ `useOpenBill` `useBillNav` `useBillProgress` `useRemoveItem` `useBillPolling`
- `mobile/src/store/`: ข้อมูลในเครื่อง `types` / `StoreProvider` / `useBillSync` (ซิงก์กับเซิร์ฟเวอร์) / `hooks`

## กติกา

1. ใช้เกินหนึ่งหน้า = ย้ายไป `components/ui` แล้วรับหน้าตาที่ต่างกันเป็น props
2. ไม่ส่ง props ต่อกันหลายชั้น ส่วนย่อยดึงเอง: เรื่องบิลใช้ `useOpenBill()` เรื่องของหน้านั้นใช้ context ของหน้า (`useCollect` หน้าแรก, `useSummary`, `useScan`) ส่ง props แค่ของชิ้นนั้นเอง เช่น `<ItemRow item={...} />`
3. ถามก่อนลบใช้ `confirmAction` จาก `src/confirm.ts`
4. ไม่ใช้จุดกลาง (U+00B7) คั่นคำ ใช้จุลภาคหรือเว้นวรรค
5. สิทธิ์มาจากเซิร์ฟเวอร์ (`perms`) เท่านั้น ข้อความตอนกดไม่ได้อยู่ที่ `DENIED` ใน `shared/src/permissions.ts`
