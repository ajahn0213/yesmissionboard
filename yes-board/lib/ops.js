// 데이터 바꾸기 — 서버 전용 (관리자 ops, 임원 행동)
import { normMember, normMeeting, normItem, normTask, normProposal, uid, tally, isMine, VOTES, TASK_STATUS, OUTCOMES } from './model';

const COLL = { members: normMember, meetings: normMeeting, items: normItem, tasks: normTask, proposals: normProposal };
const now = () => new Date().toISOString();
function no(msg = '권한이 없습니다.') { const e = new Error(msg); e.status = 403; throw e; }

// ---------- 관리자(담당 목회자)
export function applyAdminOp(d, op) {
  switch (op?.type) {
    case 'upsert': {
      const norm = COLL[op.coll]; if (!norm) no('잘못된 요청입니다.');
      const list = d[op.coll];
      const i = list.findIndex((x) => x.id === op.item?.id);
      // 비밀 값(개인 링크)은 화면에서 바꾸지 못하게
      const keep = op.coll === 'members' && i >= 0 ? { linkHash: list[i].linkHash, linkEnc: list[i].linkEnc, tokenVer: list[i].tokenVer } : {};
      const votes = op.coll === 'items' && i >= 0 ? { votes: list[i].votes } : {};
      const item = norm({ ...(i >= 0 ? list[i] : {}), ...op.item, ...keep, ...votes });
      if (i >= 0) list[i] = item; else list.push(item);
      return;
    }
    case 'delete': {
      if (!COLL[op.coll]) no('잘못된 요청입니다.');
      d[op.coll] = d[op.coll].filter((x) => x.id !== op.id);
      if (op.coll === 'meetings') { d.items = d.items.filter((x) => x.meetingId !== op.id); d.tasks = d.tasks.filter((x) => x.meetingId !== op.id); }
      if (op.coll === 'items') d.tasks = d.tasks.map((t) => (t.itemId === op.id ? { ...t, itemId: '' } : t));
      return;
    }
    case 'reorder': {
      (op.ids || []).forEach((id, k) => { const it = d.items.find((x) => x.id === id); if (it) it.order = k; });
      return;
    }
    case 'vote': { // 목회자가 대신 기록 (회의 현장 손들기 등)
      const it = d.items.find((x) => x.id === op.itemId); if (!it) no('안건을 찾을 수 없습니다.');
      const m = d.members.find((x) => x.id === op.memberId && x.type === 'core'); if (!m) no('투표권이 있는 임원(Core)이 아닙니다.');
      if (!op.v) delete it.votes[m.id]; else if (VOTES[op.v]) it.votes[m.id] = { v: op.v, at: now(), by: 'admin' };
      return;
    }
    case 'outcome': {
      const it = d.items.find((x) => x.id === op.itemId); if (!it) no('안건을 찾을 수 없습니다.');
      if (!OUTCOMES[op.outcome]) no('잘못된 결과입니다.');
      it.outcome = op.outcome;
      if (typeof op.decision === 'string') it.decision = op.decision.slice(0, 3000);
      it.approvedAt = op.outcome === 'approved' ? now() : '';
      if (op.outcome !== 'open') it.voteOpen = false;
      return;
    }
    case 'proposalToMeeting': {
      const p = d.proposals.find((x) => x.id === op.id); if (!p) no('제안을 찾을 수 없습니다.');
      const mt = d.meetings.find((x) => x.id === op.meetingId); if (!mt) no('회의를 골라 주세요.');
      const order = d.items.filter((x) => x.meetingId === mt.id).length;
      d.items.push(normItem({ id: uid(), meetingId: mt.id, order, title: p.title, kind: p.kind, unit: p.unit, presenter: p.byName, narrative: p.narrative, objective: p.objective, keyResults: p.keyResults, support: p.support, link: p.link }));
      p.status = 'added'; p.meetingId = mt.id;
      return;
    }
    case 'settings': {
      const v = op.value || {};
      d.settings = {
        ...d.settings,
        orgName: String(v.orgName ?? d.settings.orgName).slice(0, 60),
        pastorName: String(v.pastorName ?? d.settings.pastorName).slice(0, 40),
        defaultPlace: String(v.defaultPlace ?? d.settings.defaultPlace).slice(0, 120),
        defaultTime: /^\d{2}:\d{2}$/.test(v.defaultTime || '') ? v.defaultTime : d.settings.defaultTime,
        autoAgenda: v.autoAgenda ?? d.settings.autoAgenda,
        dueReminders: v.dueReminders ?? d.settings.dueReminders,
        replyTo: String(v.replyTo ?? d.settings.replyTo).slice(0, 120),
      };
      return;
    }
    case 'deleteComment':
      d.comments = d.comments.filter((c) => c.id !== op.id);
      return;
    default: no('알 수 없는 요청입니다.');
  }
}

// ---------- 임원 (개인 링크로 들어온 사람)
export function applyMemberAction(d, me, a) {
  switch (a?.action) {
    case 'vote': {
      if (me.type !== 'core') no('투표는 Core 임원만 할 수 있어요. (Partner·Advisory는 의견으로 참여)');
      const it = d.items.find((x) => x.id === a.itemId); if (!it) no('안건을 찾을 수 없습니다.');
      const mt = d.meetings.find((x) => x.id === it.meetingId);
      if (!it.voteOpen || it.outcome !== 'open' || !mt || mt.status === 'draft' || mt.status === 'closed') no('지금은 투표할 수 없는 안건입니다.');
      if (!a.v) { delete it.votes[me.id]; return; }
      if (!VOTES[a.v]) no('잘못된 투표입니다.');
      it.votes[me.id] = { v: a.v, at: now(), by: me.id };
      if (a.v === 'recuse' && a.reason) it.recusals = [...it.recusals.filter((r) => !r.startsWith(me.id + ':')), `${me.id}:${String(a.reason).slice(0, 150)}`];
      return;
    }
    case 'task': {
      const t = d.tasks.find((x) => x.id === a.taskId); if (!t) no('할 일을 찾을 수 없습니다.');
      if (!isMine(t, me) && !me.isPastor) no('내가 맡은 할 일만 바꿀 수 있어요.');
      if (a.status && TASK_STATUS[a.status]) t.status = a.status;
      if (typeof a.note === 'string') t.note = a.note.slice(0, 1000);
      t.updatedAt = now(); t.updatedBy = me.name || me.title;
      return;
    }
    case 'comment': {
      const it = d.items.find((x) => x.id === a.itemId); if (!it) no('안건을 찾을 수 없습니다.');
      const text = String(a.text || '').trim().slice(0, 1500); if (!text) no('내용을 적어 주세요.');
      d.comments.push({ id: uid(), itemId: it.id, mid: me.id, name: me.name || me.title, text, at: now() });
      return;
    }
    case 'propose': {
      const p = normProposal({ ...a.proposal, id: uid(), by: me.id, byName: me.name || me.title, unit: a.proposal?.unit || me.unit, status: 'new', createdAt: now() });
      if (!p.title || p.narrative.length < 10) no('안건명과 현황(이야기)을 적어 주세요.');
      d.proposals.push(p);
      return p;
    }
    default: no('알 수 없는 요청입니다.');
  }
}

// ---------- 임원에게 보여 줄 모양 (이메일·전화·링크 값 빼고)
export function viewForMember(d, me) {
  const visibleMeetings = d.meetings.filter((m) => m.status !== 'draft');
  const ids = new Set(visibleMeetings.map((m) => m.id));
  return {
    me: { id: me.id, name: me.name, title: me.title, unit: me.unit, type: me.type, isPastor: me.isPastor },
    settings: { orgName: d.settings.orgName, pastorName: d.settings.pastorName },
    members: d.members.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name, title: m.title, unit: m.unit, type: m.type, isPastor: m.isPastor })),
    meetings: visibleMeetings,
    items: d.items.filter((i) => ids.has(i.meetingId)).map((i) => {
      const t = tally(d, i);
      return { ...i, votes: undefined, myVote: i.votes[me.id]?.v || '', tally: { yes: t.yes, no: t.no, abstain: t.abstain, recuse: t.recuse, voters: t.voters, coreCount: t.coreCount, notVoted: t.notVoted.length } };
    }),
    tasks: d.tasks,
    comments: d.comments.filter((c) => ids.has(d.items.find((i) => i.id === c.itemId)?.meetingId)),
    proposals: d.proposals.filter((p) => p.by === me.id),
  };
}

export function stripSecrets(d) {
  return { ...d, members: d.members.map(({ linkHash, linkEnc, ...m }) => ({ ...m, hasLink: !!linkHash })) };
}
