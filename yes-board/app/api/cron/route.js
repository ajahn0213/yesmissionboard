// 매일 아침 (vercel.json): 오늘·내일 회의 아젠다 자동 발송 + 내일 기한 할 일 알림
import crypto from 'crypto';
import { json, fail, todayLA } from '@/lib/auth';
import { getDoc } from '@/lib/store';
import { deliver, sendDueReminders } from '@/lib/deliver';
import { mailReady } from '@/lib/mail';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const addDays = (iso, n) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

export async function GET(req) {
  const secret = process.env.CRON_SECRET || '';
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const ok = secret.length >= 16 && got && crypto.timingSafeEqual(crypto.createHash('sha256').update(got).digest(), crypto.createHash('sha256').update(secret).digest());
  if (!ok) return fail('권한이 없습니다.', 401);
  if (!mailReady()) return json({ skipped: 'mail' });
  const appUrl = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  const today = todayLA(), tomorrow = addDays(today, 1);
  const d = await getDoc();
  const out = { agenda: [], reminders: 0 };
  if (d.settings.autoAgenda) {
    for (const m of d.meetings) {
      if ((m.date === today || m.date === tomorrow) && !m.agendaSentAt && m.status === 'planned') {
        try { const r = await deliver({ kind: 'agenda', meetingId: m.id, appUrl, auto: true }); out.agenda.push({ id: m.id, sent: r.sent }); }
        catch (e) { out.agenda.push({ id: m.id, error: e.message }); }
      }
    }
  }
  if (d.settings.dueReminders) out.reminders = await sendDueReminders(appUrl, tomorrow);
  return json(out);
}
