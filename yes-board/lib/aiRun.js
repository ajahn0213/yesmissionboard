// AI 실행 + 저장 (서버 전용)
import { getDoc, updateDoc } from './store';
import { normTask, uid } from './model';
import { makeChecklist, makeFollowups, needsChecklist, needsFollowups, aiReady } from './ai';

const todayLA = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export async function runChecklist(itemId) {
  const d = await getDoc();
  const it = d.items.find((i) => i.id === itemId); if (!it) throw new Error('안건을 찾을 수 없습니다.');
  const out = await makeChecklist(d, it);
  return updateDoc((x) => {
    const t = x.items.find((i) => i.id === itemId); if (!t) return x;
    t.checklist = out.checklist.slice(0, 8).map((c) => ({ id: uid(), text: c.text, why: c.why || '', done: false }));
    t.prepNote = out.prepNote || '';
    return x;
  });
}

export async function runFollowups(itemId) {
  const d = await getDoc();
  const it = d.items.find((i) => i.id === itemId); if (!it) throw new Error('안건을 찾을 수 없습니다.');
  const tasks = await makeFollowups(d, it, todayLA());
  return updateDoc((x) => {
    const t = x.items.find((i) => i.id === itemId); if (!t || t.followupsAt) return x; // 이미 만들었으면 두 번 만들지 않음
    tasks.forEach((k) => x.tasks.push(normTask({ ...k, id: uid(), meetingId: t.meetingId, itemId: t.id, ai: true, status: 'todo', updatedBy: 'AI 제안' })));
    t.followupsAt = new Date().toISOString();
    return x;
  });
}

// 회의 전체: 체크리스트 없는 안건 / 후속 작업 없는 안건을 한꺼번에 (실패해도 메일은 나가게 조용히)
export async function runForMeeting(meetingId, kind) {
  if (!aiReady()) return 0;
  const d = await getDoc();
  const list = kind === 'checklist' ? needsChecklist(d, meetingId) : needsFollowups(d, meetingId);
  const res = await Promise.allSettled(list.slice(0, 10).map((i) => (kind === 'checklist' ? runChecklist(i.id) : runFollowups(i.id))));
  res.forEach((r) => r.status === 'rejected' && console.error('[ai]', r.reason?.message));
  return res.filter((r) => r.status === 'fulfilled').length;
}
