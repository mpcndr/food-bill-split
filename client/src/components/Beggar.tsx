import { useState } from 'react';

/**
 * ตัวละครน้องขอทาน — ตอนนี้เป็น wireframe รอภาพจริงจากนักวาด
 *
 * ใส่ภาพจริงได้โดยวางไฟล์ไว้ที่ client/public/beggar/<mood>.png
 * ถ้ายังไม่มีไฟล์ จะแสดงกรอบ wireframe พร้อมคำอธิบายว่าภาพนั้นต้องสื่ออะไร
 */
export type Mood = 'ask' | 'cry' | 'sob' | 'giveup' | 'happy';

const EXT = 'png';

/** บรีฟสำหรับนักวาด (แสดงในกรอบ wireframe ด้วย) */
export const MOOD_BRIEF: Record<Mood, { title: string; note: string }> = {
  ask: { title: '1. ขอดี ๆ', note: 'ยิ้มหวาน ตาแป๋ว ยื่นชามเปล่า' },
  cry: { title: '2. ร้องไห้อ้อน', note: 'น้ำตาไหลเป็นสาย ปากเปิดร้องไห้' },
  sob: { title: '3. เบะ บีบน้ำตา', note: 'หลับตาปี๋ ปากเบะสั่น ๆ ตัวสั่น' },
  giveup: { title: '4. ยอมแพ้', note: 'หน้าเศร้า โบกผ้าเช็ดหน้าลา' },
  happy: { title: '5. ได้เงินแล้ว', note: 'ดีใจกระโดด เหรียญเต็มชาม' },
};

export function Beggar({ mood }: { mood: Mood }) {
  const [missing, setMissing] = useState<Record<string, boolean>>({});
  const brief = MOOD_BRIEF[mood];

  return (
    <div className={`beggar mood-${mood}`}>
      <div className="body">
        {!missing[mood] ? (
          <img
            key={mood}
            src={`/beggar/${mood}.${EXT}`}
            alt={brief.title}
            className="beggar-img"
            onError={() => setMissing((m) => ({ ...m, [mood]: true }))}
          />
        ) : (
          <svg viewBox="0 0 200 230" className="wireframe" role="img" aria-label={`ภาพ ${brief.title} (รอภาพจริง)`}>
            <rect x={4} y={4} width={192} height={222} rx={10} fill="#f5f5f5" stroke="#9e9e9e" strokeWidth={2} strokeDasharray="8 6" />
            <path d="M4 4 L196 226 M196 4 L4 226" stroke="#e0e0e0" strokeWidth={1.5} />
            {/* โครงคร่าว ๆ: หัว ตัว ชาม */}
            <circle cx={100} cy={64} r={32} fill="#fff" stroke="#757575" strokeWidth={2} />
            <path d="M60 150 q0 -44 40 -54 q40 10 40 54z" fill="#fff" stroke="#757575" strokeWidth={2} />
            <path d="M76 140 h48 q-4 16 -24 16 q-20 0 -24 -16z" fill="#fff" stroke="#757575" strokeWidth={2} />
            <text x={100} y={180} textAnchor="middle" fontSize={15} fontWeight={700} fill="#424242">
              {brief.title}
            </text>
            <text x={100} y={198} textAnchor="middle" fontSize={11} fill="#616161">
              {brief.note}
            </text>
            <text x={100} y={217} textAnchor="middle" fontSize={9} fill="#9e9e9e">
              public/beggar/{mood}.{EXT}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
