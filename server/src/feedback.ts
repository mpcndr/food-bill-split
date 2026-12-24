/**
 * Stars and comments for นังหนู (table feedback).
 *   source 'tip-sheet': the sheet at the end of a bill. One rating per person per bill; rating again updates it.
 *   source 'me': "ส่งความเห็นถึงนังหนู" in the Me tab. Every message is kept.
 * Store reviews (App Store / Play) are a separate thing and never depend on these stars.
 */
import { db } from './db.ts';

export const COMMENT_MAX = 1000;
export type FeedbackSource = 'tip-sheet' | 'me';

export interface FeedbackInput {
  source: FeedbackSource;
  billId: string | null;
  stars: number | null;
  /** Tip in satang (1 baht = 100). */
  tipSatang: number | null;
  comment: string | null;
  appVersion: string | null;
  platform: string | null;
}

const short = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** Check what the app sent. Returns the clean input, or a Thai message saying what is wrong. */
export function parseFeedback(body: unknown): FeedbackInput | string {
  const b = (body ?? {}) as Record<string, unknown>;
  const source = b.source;
  if (source !== 'tip-sheet' && source !== 'me') return 'source ต้องเป็น tip-sheet หรือ me';
  const stars = b.stars ?? null;
  if (stars !== null && !(Number.isInteger(stars) && (stars as number) >= 1 && (stars as number) <= 5)) return 'ดาวต้องเป็น 1 ถึง 5';
  const tip = b.tipSatang ?? null;
  if (tip !== null && !(Number.isInteger(tip) && (tip as number) >= 0 && (tip as number) <= 10_000_000)) return 'ทิปต้องเป็นจำนวนเต็มสตางค์ ตั้งแต่ 0';
  if (b.comment != null && typeof b.comment !== 'string') return 'ความเห็นต้องเป็นข้อความ';
  if (typeof b.comment === 'string' && b.comment.length > COMMENT_MAX) return `ความเห็นยาวได้ไม่เกิน ${COMMENT_MAX} ตัวอักษร`;
  const comment = short(b.comment, COMMENT_MAX);
  const billId = short(b.billId, 100);
  if (source === 'tip-sheet' && !billId) return 'ต้องบอกว่าเป็นบิลไหน (billId)';
  if (source === 'me' && !comment && stars === null) return 'ยังไม่ได้เขียนอะไรเลย';
  return {
    source,
    billId: source === 'tip-sheet' ? billId : null,
    stars: stars as number | null,
    tipSatang: tip as number | null,
    comment,
    appVersion: short(b.appVersion, 40),
    platform: short(b.platform, 20),
  };
}

export async function saveFeedback(userId: string, f: FeedbackInput): Promise<{ id: string }> {
  const params = [userId, f.billId, f.source, f.stars, f.tipSatang, f.comment, f.appVersion, f.platform];
  const { rows } =
    f.source === 'tip-sheet'
      ? await db().query<{ id: string }>(
          `INSERT INTO kt_feedback (user_id, bill_id, source, stars, tip_satang, comment, app_version, platform)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (user_id, bill_id) WHERE bill_id IS NOT NULL DO UPDATE SET
             stars = COALESCE(EXCLUDED.stars, kt_feedback.stars),
             tip_satang = COALESCE(EXCLUDED.tip_satang, kt_feedback.tip_satang),
             comment = COALESCE(EXCLUDED.comment, kt_feedback.comment),
             app_version = EXCLUDED.app_version, platform = EXCLUDED.platform, updated_at = now()
           RETURNING id`,
          params,
        )
      : await db().query<{ id: string }>(
          `INSERT INTO kt_feedback (user_id, bill_id, source, stars, tip_satang, comment, app_version, platform)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
          params,
        );
  return { id: rows[0]!.id };
}

/** Weekly average stars and the latest comments, for npm run feedback. */
export async function feedbackSummary(weeks = 8, latest = 20) {
  const byWeek = await db().query<{ week: string; ratings: string; avg: string | null; low: string; tips: string }>(
    `SELECT to_char(date_trunc('week', created_at AT TIME ZONE 'Asia/Bangkok'), 'YYYY-MM-DD') AS week,
            count(stars) AS ratings, round(avg(stars), 2) AS avg,
            count(*) FILTER (WHERE stars <= 3) AS low, coalesce(sum(tip_satang), 0) AS tips
       FROM kt_feedback
      WHERE created_at > now() - make_interval(weeks => $1)
      GROUP BY 1 ORDER BY 1 DESC`,
    [weeks],
  );
  const comments = await db().query<{ at: string; source: string; stars: number | null; comment: string; app_version: string | null }>(
    `SELECT to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI') AS at, source, stars, comment, app_version
       FROM kt_feedback WHERE comment IS NOT NULL ORDER BY created_at DESC LIMIT $1`,
    [latest],
  );
  return { byWeek: byWeek.rows, comments: comments.rows };
}
