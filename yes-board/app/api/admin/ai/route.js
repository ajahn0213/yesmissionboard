// 관리자: 안건 AI — 논의 체크리스트 / 후속 작업
import { guardAdmin, json, fail } from '@/lib/auth';
import { aiReady } from '@/lib/ai';
import { runChecklist, runFollowups, runForMeeting, runMinutes } from '@/lib/aiRun';
import { getDoc, updateDoc, rateLimit } from '@/lib/store';
import { stripSecrets } from '@/lib/ops';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(req) {
  const g = await guardAdmin(req); if (g.error) return g.error;
  if (!aiReady()) return fail('ANTHROPIC_API_KEY가 있어야 AI 기능을 쓸 수 있어요.', 503);
  if (!(await rateLimit('ai', 'admin', 120, 3600))) return fail('잠시 뒤 다시 해 주세요.', 429);
  const { kind, itemId, meetingId, again } = await req.json().catch(() => ({}));
  try {
    if (kind === 'minutes') await runMinutes(meetingId);
    else if (meetingId) await runForMeeting(meetingId, kind);
    else if (kind === 'checklist') await runChecklist(itemId);
    else if (kind === 'followups') {
      if (again) await updateDoc((x) => { const t = x.items.find((i) => i.id === itemId); if (t) t.followupsAt = ''; return x; });
      await runFollowups(itemId);
    } else return fail('잘못된 요청입니다.');
    return json({ doc: stripSecrets(await getDoc()) });
  } catch (e) { return fail(e.message || 'AI가 응답하지 않았어요. 잠시 뒤 다시 해 주세요.', 502); }
}
