import { useEffect, useState } from 'react';
import { Beggar, type Mood } from './Beggar.tsx';

/**
 * ป๊อปอัปขอโดเนทสไตล์ "ขอทาน"
 * ไม่ → ร้องไห้อ้อน → ไม่ → เบะปากบีบน้ำตา → ไม่ → ยอมให้ปิด
 * ตั้งค่าช่องทางโดเนทใน client/.env (ดู .env.example)
 */

const DONATE_QR = import.meta.env.VITE_DONATE_QR_IMAGE as string | undefined;
const DONATE_TEXT = import.meta.env.VITE_DONATE_TEXT as string | undefined;
const DONATE_URL = import.meta.env.VITE_DONATE_URL as string | undefined;

interface Stage {
  mood: Mood;
  say: string;
  yes: string;
  no: string | null;
}

const STAGES: Stage[] = [
  {
    mood: 'ask',
    say: 'หารบิลเสร็จแล้วน้าา~ 🥺\nขอโดเนทหน่อยได้ไหมคะ ค่าข้าวมื้อนี้หนูยังไม่ได้กินเลย',
    yes: 'ได้สิ 💸',
    no: 'ไม่',
  },
  {
    mood: 'cry',
    say: 'ฮือออออ… ไม่ให้จริง ๆ เหรอคะ 😭\nหนูให้ใช้ฟรีนะ ไม่มีโฆษณาด้วย\nแค่ 10 บาทก็ยังดีน้าาา',
    yes: 'โอเค ๆ ให้ก็ได้',
    no: 'ไม่',
  },
  {
    mood: 'sob',
    say: 'แง้~~~ ใจร้ายยยย 😢\nสร้อยทองเส้นนี้ยังผ่อนไม่หมดเลยนะ…\nดูดิ บีบน้ำตาให้ดูแล้วเนี่ย',
    yes: 'ใจอ่อนแล้ว ให้ก็ได้ 🥹',
    no: 'ไม่ ก็คือไม่',
  },
  {
    mood: 'giveup',
    say: 'ก็ได้ค่ะ… ไปก็ได้ 🥲\nไว้หารบิลครั้งหน้า หนูมาขอใหม่นะ',
    yes: 'เดี๋ยว ๆ ให้ก็ได้',
    no: null,
  },
];

export function DonateDialog({
  onClose,
  onDonated,
  tipAmount,
}: {
  onClose: () => void;
  onDonated: () => void;
  /** มาจากปุ่ม "ปัดเศษให้น้องขอทาน" — ข้ามฉากขอ ไปหน้าขอบคุณเลย */
  tipAmount?: number;
}) {
  const [stage, setStage] = useState(0);
  const [donated, setDonated] = useState(!!tipAmount);
  const canClose = donated || stage === STAGES.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canClose, onClose]);

  const s = STAGES[stage];
  const mood: Mood = donated ? 'happy' : s.mood;

  const yes = () => {
    setDonated(true);
    onDonated();
  };

  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (canClose) onClose();
        else setStage((x) => Math.min(x + 1, STAGES.length - 1)); // จะหนีเหรอ ถือว่าตอบ "ไม่"
      }}
    >
      <div className={`dialog beg ${donated ? 'beg-happy' : `beg-${s.mood}`}`} role="dialog" aria-modal="true" aria-label="ขอโดเนท">
        {canClose && (
          <button className="icon beg-close" onClick={onClose} aria-label="ปิด">
            ✕
          </button>
        )}
        <div className="beg-art">
          <Beggar mood={mood} />
        </div>
        {!donated ? (
          <>
            <p className="bubble" key={stage}>
              {s.say}
            </p>
            <div className="beg-actions">
              <button className="primary big" onClick={yes}>
                {s.yes}
              </button>
              {s.no ? (
                <button className="big no" onClick={() => setStage((x) => x + 1)}>
                  {s.no}
                </button>
              ) : (
                <button className="big" onClick={onClose}>
                  ปิด
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="bubble">
              {tipAmount
                ? `เศษ ${tipAmount.toFixed(2)} บาท ก็มีค่าสำหรับหนูนะคะ 🥹🙏\nขอให้รวย ๆ เฮง ๆ หารบิลทีไรยอดตรงทุกที!`
                : 'ขอบคุณค่าาาา 🙏✨\nขอให้รวย ๆ เฮง ๆ หารบิลทีไรยอดตรงทุกที!'}
            </p>
            <div className="donate-info">
              {DONATE_QR && <img src={DONATE_QR} alt="QR สำหรับโดเนท" className="donate-qr" />}
              {DONATE_TEXT && <p className="donate-text">{DONATE_TEXT}</p>}
              {DONATE_URL && (
                <a className="button primary big" href={DONATE_URL} target="_blank" rel="noreferrer">
                  ไปหน้าโดเนท
                </a>
              )}
              {!DONATE_QR && !DONATE_TEXT && !DONATE_URL && (
                <p className="muted small-text">(เจ้าของแอปยังไม่ได้ใส่ช่องทางโดเนท — ใจถึงแล้ว ขอบคุณน้า)</p>
              )}
            </div>
            <div className="beg-actions">
              <button className="big" onClick={onClose}>
                ปิด
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── จะขอเมื่อไหร่ ────────────────────────────────────────────────
const KEY = 'khotan:begging';
const DONATED_SNOOZE = 30 * 24 * 3600 * 1000; // โดเนทแล้ว พักขอ 30 วัน
const ASK_GAP = 10 * 60 * 1000; // ไม่ขอถี่กว่า 10 นาทีครั้ง

interface BegState {
  lastAsked?: number;
  donatedAt?: number;
}

function read(): BegState {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as BegState;
  } catch {
    return {};
  }
}

function write(s: BegState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function shouldBeg(now = Date.now()): boolean {
  const s = read();
  if (s.donatedAt && now - s.donatedAt < DONATED_SNOOZE) return false;
  if (s.lastAsked && now - s.lastAsked < ASK_GAP) return false;
  return true;
}

export function markAsked() {
  write({ ...read(), lastAsked: Date.now() });
}

export function markDonated() {
  write({ ...read(), donatedAt: Date.now() });
}
