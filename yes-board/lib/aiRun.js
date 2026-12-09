// AI 실행 + 저장 (서버 전용)
import { getDoc, updateDoc } from './store';
import { normTask, uid } from './model';
import { makeChecklist, makeFollowups, makeMinutes, needsChecklist, needsFollowups, aiReady } from './ai';
import { scribesOf } from './model';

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

// 회의록 만들기: 비어 있는 안건의 '논의 요지'도 채워 줌
export async function runMinutes(meetingId, auto = false) {
  const d = await getDoc();
  const mt = d.meetings.find((m) => m.id === meetingId); if (!mt) throw new Error('회의를 찾을 수 없습니다.');
  const { text, per } = await makeMinutes(d, mt);
  return updateDoc((x) => {
    const m = x.meetings.find((k) => k.id === meetingId); if (!m) return x;
    m.minutes = { ...m.minutes, text, at: new Date().toISOString(), auto, publishedAt: '' };
    per.forEach((p) => { const it = x.items.find((i) => i.id === p.id && i.meetingId === meetingId); if (it && !it.discussion && typeof p.discussion === 'string') it.discussion = p.discussion.slice(0, 5000); });
    return x;
  });
}

// 기록 대상 임원이 모두 '다 적었어요'를 누르면 자동으로 회의록 초안
export async function maybeAutoMinutes(meetingId) {
  if (!aiReady()) return false;
  const d = await getDoc();
  const mt = d.meetings.find((m) => m.id === meetingId);
  if (!mt || mt.minutes.text || !['live', 'done', 'closed'].includes(mt.status)) return false;
  const need = scribesOf(d, mt);
  if (!need.length || !need.every((m) => mt.notesDone.includes(m.id))) return false;
  await runMinutes(meetingId, true);
  return true;
}
