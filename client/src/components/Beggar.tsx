/** ขอทานรวย ๆ (ตัวละครออริจินัล) — วาดด้วย SVG, เปลี่ยนสีหน้าตาม mood */
export type Mood = 'ask' | 'cry' | 'sob' | 'giveup' | 'happy';

const SKIN = '#f1c27d';
const INK = '#3b2a20';

function Eyes({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'ask':
      // ตาแป๋ว ๆ แบบลูกหมา
      return (
        <g>
          {[82, 118].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy={78} rx={9} ry={11} fill="#fff" stroke={INK} strokeWidth={2} />
              <circle cx={x} cy={80} r={6.5} fill={INK} />
              <circle cx={x + 2.5} cy={76.5} r={2.6} fill="#fff" />
              <circle cx={x - 2} cy={83} r={1.2} fill="#fff" />
            </g>
          ))}
          <path d="M72 64 q10 -6 18 -1 M110 63 q8 -5 18 1" stroke={INK} strokeWidth={2.5} fill="none" strokeLinecap="round" />
        </g>
      );
    case 'cry':
      return (
        <g>
          <path d="M73 80 q9 7 18 0 M109 80 q9 7 18 0" stroke={INK} strokeWidth={3} fill="none" strokeLinecap="round" />
          <path d="M72 62 q9 4 18 -2 M110 60 q9 6 18 2" stroke={INK} strokeWidth={2.5} fill="none" strokeLinecap="round" />
          {/* สายน้ำตา */}
          <path className="tear-stream" d="M80 86 q-2 18 -4 40 M120 86 q2 18 4 40" stroke="#4fc3f7" strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.85} />
        </g>
      );
    case 'sob':
      // หลับตาปี๋ > <  บีบน้ำตา
      return (
        <g>
          <path d="M72 72 l14 7 l-14 7 M128 72 l-14 7 l14 7" stroke={INK} strokeWidth={3.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M70 60 q10 6 20 0 M110 60 q10 6 20 0" stroke={INK} strokeWidth={2.5} fill="none" strokeLinecap="round" />
          <circle className="squeeze" cx={68} cy={86} r={4} fill="#4fc3f7" />
          <circle className="squeeze" cx={132} cy={86} r={4} fill="#4fc3f7" />
        </g>
      );
    case 'giveup':
      return (
        <g>
          <path d="M74 80 h16 M110 80 h16" stroke={INK} strokeWidth={3} strokeLinecap="round" />
          <path d="M74 75 q8 -3 16 0 M110 75 q8 -3 16 0" stroke={INK} strokeWidth={1.5} fill="none" opacity={0.6} />
          <path d="M72 64 q9 3 18 -1 M110 63 q9 4 18 1" stroke={INK} strokeWidth={2.5} fill="none" strokeLinecap="round" />
          <path className="tear-one" d="M124 84 q4 6 0 10 q-4 -4 0 -10z" fill="#4fc3f7" />
        </g>
      );
    case 'happy':
      return (
        <g>
          <path d="M73 82 q9 -12 18 0 M109 82 q9 -12 18 0" stroke={INK} strokeWidth={3.2} fill="none" strokeLinecap="round" />
          <path d="M72 62 q10 -6 18 -1 M110 61 q8 -5 18 1" stroke={INK} strokeWidth={2.5} fill="none" strokeLinecap="round" />
        </g>
      );
  }
}

function Mouth({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'ask':
      return <path d="M92 104 q8 7 16 0" stroke={INK} strokeWidth={2.5} fill="none" strokeLinecap="round" />;
    case 'cry':
      return (
        <g>
          <ellipse cx={100} cy={108} rx={13} ry={10} fill="#7b2d26" stroke={INK} strokeWidth={2} />
          <ellipse cx={100} cy={113} rx={7} ry={3.5} fill="#e57373" />
        </g>
      );
    case 'sob':
      // ปากเบะ ริมฝีปากล่างยื่น สั่น ๆ
      return (
        <g className="lip">
          <path d="M84 104 q4 -5 8 0 q4 5 8 0 q4 -5 8 0 q4 5 8 0" stroke={INK} strokeWidth={2.5} fill="none" strokeLinecap="round" />
          <path d="M88 109 q12 9 24 0" stroke={INK} strokeWidth={2.5} fill="#e57373" strokeLinecap="round" />
        </g>
      );
    case 'giveup':
      return <path d="M91 108 q9 -5 18 0" stroke={INK} strokeWidth={2.5} fill="none" strokeLinecap="round" />;
    case 'happy':
      return (
        <g>
          <path d="M84 100 q16 22 32 0 z" fill="#7b2d26" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <path d="M90 101 h20 v3 q-10 3 -20 0z" fill="#fff" />
        </g>
      );
  }
}

export function Beggar({ mood }: { mood: Mood }) {
  return (
    <svg viewBox="0 0 200 230" className={`beggar mood-${mood}`} role="img" aria-label="ขอทาน">
      <ellipse cx={100} cy={218} rx={78} ry={9} fill="#000" opacity={0.08} />
      <g className="body">
        {/* ตัว + เสื้อปะ */}
        <path d="M52 205 q-4 -62 22 -78 h52 q26 16 22 78z" fill="#8d6e63" stroke={INK} strokeWidth={2.5} />
        <rect x={64} y={160} width={18} height={16} fill="#bcaaa4" stroke={INK} strokeWidth={1.5} transform="rotate(-8 73 168)" />
        <path d="M66 162 l14 12 M80 162 l-14 12" stroke={INK} strokeWidth={1} opacity={0.5} transform="rotate(-8 73 168)" />
        <rect x={122} y={176} width={16} height={14} fill="#a5d6a7" stroke={INK} strokeWidth={1.5} transform="rotate(10 130 183)" />
        {/* สร้อยทองเส้นโต — ขอทานรวย */}
        <path d="M76 128 q24 32 48 0" stroke="#f5c400" strokeWidth={5} fill="none" strokeLinecap="round" />
        <circle cx={100} cy={152} r={9} fill="#ffd54f" stroke="#c79a00" strokeWidth={2} />
        <text x={100} y={156.5} textAnchor="middle" fontSize={12} fontWeight={700} fill="#8a6a00">฿</text>

        {/* แขนถือชาม */}
        <path d="M62 150 q-6 34 22 44 M138 150 q6 34 -22 44" stroke={INK} strokeWidth={2.5} fill="#8d6e63" />
        <circle cx={84} cy={194} r={7} fill={SKIN} stroke={INK} strokeWidth={2} />
        <circle cx={116} cy={194} r={7} fill={SKIN} stroke={INK} strokeWidth={2} />
        {/* นาฬิกาทอง */}
        <rect x={120} y={182} width={12} height={7} rx={2} fill="#ffd54f" stroke="#c79a00" strokeWidth={1.5} transform="rotate(-30 126 185)" />

        {/* ชามขอทาน */}
        <path d="M70 196 h60 q-4 24 -30 24 q-26 0 -30 -24z" fill="#6d4c41" stroke={INK} strokeWidth={2.5} />
        <path d="M70 196 h60" stroke="#a1887f" strokeWidth={3} />
        {mood === 'happy' && (
          <g className="coins">
            <circle cx={88} cy={193} r={6} fill="#ffd54f" stroke="#c79a00" strokeWidth={1.5} />
            <circle cx={101} cy={190} r={6} fill="#ffd54f" stroke="#c79a00" strokeWidth={1.5} />
            <circle cx={113} cy={193} r={6} fill="#ffd54f" stroke="#c79a00" strokeWidth={1.5} />
          </g>
        )}
        {mood === 'ask' && <circle cx={100} cy={194} r={4} fill="#9e9e9e" stroke="#616161" strokeWidth={1} />}

        {/* หัว */}
        <g className="head">
          <circle cx={100} cy={82} r={44} fill={SKIN} stroke={INK} strokeWidth={2.5} />
          {/* ผมยุ่ง ๆ */}
          <path d="M58 72 q-2 -30 22 -38 q-2 -10 14 -8 q6 -10 18 -2 q14 -4 16 10 q18 4 16 36 q-8 -14 -18 -16 q-6 8 -16 4 q-10 8 -20 2 q-10 6 -20 -2 q-8 6 -12 14z" fill="#4e342e" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <circle cx={70} cy={96} r={7} fill="#ff8a80" opacity={mood === 'giveup' ? 0.25 : 0.55} />
          <circle cx={130} cy={96} r={7} fill="#ff8a80" opacity={mood === 'giveup' ? 0.25 : 0.55} />
          <Eyes mood={mood} />
          <Mouth mood={mood} />
        </g>

        {/* น้ำตาที่หยดลงมา */}
        {(mood === 'cry' || mood === 'sob') && (
          <g>
            <path className="drop d1" d="M76 120 q5 8 0 13 q-5 -5 0 -13z" fill="#4fc3f7" />
            <path className="drop d2" d="M124 120 q5 8 0 13 q-5 -5 0 -13z" fill="#4fc3f7" />
            {mood === 'sob' && <path className="drop d3" d="M100 122 q5 8 0 13 q-5 -5 0 -13z" fill="#4fc3f7" />}
          </g>
        )}
        {mood === 'happy' && (
          <g className="sparkles" fill="#ffd54f">
            <path d="M30 40 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 l10 -4z" />
            <path d="M168 30 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3z" />
            <path d="M162 120 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3z" />
          </g>
        )}
        {mood === 'giveup' && (
          // โบกผ้าเช็ดหน้าลา
          <path className="hanky" d="M120 190 l26 -24 l8 17 z" fill="#fff" stroke={INK} strokeWidth={1.5} />
        )}
      </g>
    </svg>
  );
}
