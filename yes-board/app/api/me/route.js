import { memberSession, json, fail, writeOk } from '@/lib/auth';
import { updateDoc } from '@/lib/store';
import { applyMemberAction, viewForMember } from '@/lib/ops';
import { maybeAutoMinutes } from '@/lib/aiRun';
import { getDoc } from '@/lib/store';

export const maxDuration = 120;

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await memberSession();
  if (!s) return fail('개인 링크로 다시 들어와 주세요.', 401);
  return json(viewForMember(s.doc, s.member));
}

export async function POST(req) {
  if (!writeOk(req)) return fail('잘못된 요청입니다.', 403);
  const s = await memberSession();
  if (!s) return fail('개인 링크로 다시 들어와 주세요.', 401);
  const body = await req.json().catch(() => ({}));
  try {
    let me;
    let d = await updateDoc((doc) => { me = doc.members.find((m) => m.id === s.member.id); applyMemberAction(doc, me, body); return doc; });
    if (body.action === 'notesDone' && body.done) { try { if (await maybeAutoMinutes(body.meetingId)) d = await getDoc(); } catch (e) { console.error('[ai minutes]', e.message); } }
    return json(viewForMember(d, d.members.find((m) => m.id === s.member.id)));
  } catch (e) { return fail(e.message || '저장하지 못했습니다.', e.status || 400); }
}
