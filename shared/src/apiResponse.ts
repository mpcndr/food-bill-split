/**
 * Every JSON response from the server has the same shape:
 *   { code: "KT00000", message: "ok", data: {} | [] | null }
 * code "KT00000" = success. Anything else is an error, and message is Thai text to show the user.
 * The HTTP status still matches (200, 400, 401, 403, 404…), so either can be checked.
 * File downloads (/api/export) are the only responses that are not wrapped.
 */
export const API_CODE = {
  /** สำเร็จ */
  OK: 'KT00000',
  /** ขอเข้าห้องบิลแล้ว รอเจ้าของอนุมัติ (HTTP 202) */
  JOIN_PENDING: 'KT00001',

  /** ข้อมูลที่ส่งมาไม่ครบหรือไม่ถูกต้อง */
  BAD_REQUEST: 'KT40000',
  /** บิลไม่ผ่านการตรวจรูปแบบ (data.details บอกว่าช่องไหน) */
  INVALID_BILL: 'KT40001',
  /** ไม่ได้ส่งรูป ไม่ใช่รูป หรือรูปเสีย */
  INVALID_IMAGE: 'KT40002',
  /** ไฟล์นำเข้าไม่ใช่ .xlsx / .csv */
  INVALID_FILE: 'KT40003',

  /** ไม่มี token หรือ token ไม่ถูกต้อง: ขอ session ใหม่ */
  UNAUTHORIZED: 'KT40100',

  /** ไม่มีสิทธิ์ทำสิ่งนี้ (data.violations บอกว่าอะไร) */
  FORBIDDEN: 'KT40300',
  /** รอเจ้าของบิลอนุมัติ ยังไม่เห็นอะไรในบิล */
  PENDING_APPROVAL: 'KT40301',
  /** ไม่ได้อยู่ในห้องบิลนี้ ต้องขอเข้าร่วมก่อน */
  NOT_MEMBER: 'KT40302',

  /** ไม่พบ */
  NOT_FOUND: 'KT40400',
  /** บิลนี้ถูกลบไปแล้ว: แอปเอาสำเนาในเครื่องออก ห้ามสร้างใหม่ */
  BILL_DELETED: 'KT40401',
  /** ไฟล์หรือรูปใหญ่เกิน */
  TOO_LARGE: 'KT41300',
  TOO_MANY: 'KT42900',
  /** เซิร์ฟเวอร์ผิดพลาด */
  SERVER_ERROR: 'KT50000',
  /** ดึงอัตราแลกเปลี่ยนไม่ได้ (ให้ผู้ใช้ใส่เอง) */
  FX_UNAVAILABLE: 'KT50201',
} as const;

export type ApiCode = (typeof API_CODE)[keyof typeof API_CODE];

export interface ApiResponse<T> {
  code: ApiCode;
  message: string;
  data: T;
}
