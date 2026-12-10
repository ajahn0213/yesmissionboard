import { guardAdmin, json, fail } from '@/lib/auth';
import { deliver } from '@/lib/deliver';
import { rateLimit } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(req) {
  const g = await guardAdmin(req); if (g.error) return g.error;
  const { kind, meetingId, memberIds, itemIds } = await req.json().catch(() => ({}));
  if (!['agenda', 'result', 'link', 'vote', 'voteResult'].includes(kind)) return fail('잘못된 요청입니다.');
  if (!(await rateLimit('mail', 'admin', 30, 3600))) return fail('잠시 뒤 다시 보내 주세요.', 429);
  const appUrl = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  try { return json(await deliver({ kind, meetingId, memberIds, itemIds, appUrl })); }
  catch (e) { return fail(e.message || '보내지 못했습니다.', 400); }
}
