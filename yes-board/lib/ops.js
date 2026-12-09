// 데이터 바꾸기 — 서버 전용 (관리자 ops, 임원 행동)
import { normMember, normMeeting, normItem, normTask, normProposal, uid, tally, isMine, VOTES, TASK_STATUS, OUTCOMES, unresolvedFor, fmtDate, ownerOf, nextMeeting } from './model';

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
    case 'carryOver': {
      const mt = d.meetings.find((x) => x.id === op.meetingId); if (!mt) no('회의를 찾을 수 없습니다.');
      const cands = unresolvedFor(d, mt.id).filter((i) => !Array.isArray(op.itemIds) || op.itemIds.includes(i.id));
      if (!cands.length) return;
      const list = d.items.filter((x) => x.meetingId === mt.id).sort((a, b) => a.order - b.order);
      // 마무리(결정·액션 플랜·클로징 기도) 안건 앞에 넣기
      let at = list.findIndex((x) => /클로징|결정 및 액션/.test(x.title));
      if (at < 0) at = list.length;
      const added = [];
      for (const old of cands) {
        const from = d.meetings.find((x) => x.id === old.meetingId);
        const prevLine = `${fmtDate(from?.date, false) || from?.title || '지난 회의'} ${old.outcome === 'held' ? '보류' : '미결'}` +
          (old.discussion ? ` — ${old.discussion}` : '') + (old.decision ? ` (정리: ${old.decision})` : '');
        const voteLine = old.kind === 'decision' && Object.keys(old.votes || {}).length ? ' [투표했으나 결정되지 않음]' : '';
        const it = normItem({
          ...old, id: uid(), meetingId: mt.id, outcome: 'open', votes: {}, voteOpen: false, recusals: [],
          decision: '', discussion: '', approvedAt: '', followupsAt: '',
          carriedFrom: old.id, carriedTo: '', firstMeetingId: old.firstMeetingId || old.meetingId, carryCount: (old.carryCount || 0) + 1,
          history: [old.history, prevLine + voteLine].filter(Boolean).join('\n').slice(-4000),
        });
        old.carriedTo = it.id;
        // 끝나지 않은 할 일은 새 안건으로 따라감
        d.tasks.forEach((tk) => { if (tk.itemId === old.id && tk.status !== 'done') tk.itemId = it.id; });
        d.items.push(it); added.push(it);
      }
      const ordered = [...list.slice(0, at), ...added, ...list.slice(at)];
      ordered.forEach((x, k) => { x.order = k; });
      return;
    }
    case 'pullCarried': { // 새 회의로: 아직 시작 안 한 다른 회의에 넘어가 있던(손대지 않은) 안건을 가져옴
      const mt = d.meetings.find((x) => x.id === op.meetingId); if (!mt) no('회의를 찾을 수 없습니다.');
      const from = new Set(d.meetings.filter((x) => x.id !== mt.id && ['draft', 'planned'].includes(x.status) && !x.agendaSentAt && (!x.date || !mt.date || x.date < mt.date)).map((x) => x.id));
      const moving = d.items.filter((i) => from.has(i.meetingId) && i.carriedFrom && i.outcome === 'open' && !Object.keys(i.votes || {}).length && !i.discussion && !i.decision);
      if (!moving.length) return;
      const list = d.items.filter((x) => x.meetingId === mt.id).sort((a, b) => a.order - b.order);
      let at = list.findIndex((x) => /클로징|결정 및 액션/.test(x.title)); if (at < 0) at = list.length;
      moving.forEach((i) => { i.meetingId = mt.id; d.tasks.forEach((tk) => { if (tk.itemId === i.id) tk.meetingId = mt.id; }); });
      [...list.slice(0, at), ...moving, ...list.slice(at)].forEach((x, k) => { x.order = k; });
      return;
    }
    case 'uncarry': { // 넘어온 안건을 이번 회의에서 빼고, 다음에도 안 올림
      const it = d.items.find((x) => x.id === op.itemId); if (!it || !it.carriedFrom) no('넘어온 안건이 아닙니다.');
      const src = d.items.find((x) => x.id === it.carriedFrom);
      d.tasks.forEach((tk) => { if (tk.itemId === it.id) tk.itemId = src ? src.id : ''; });
      if (src) src.carriedTo = 'stop';
      d.items = d.items.filter((x) => x.id !== it.id);
      return;
    }
    case 'dropCarry': { // 더 이상 다음 회의로 넘기지 않기
      const it = d.items.find((x) => x.id === op.itemId); if (!it) no('안건을 찾을 수 없습니다.');
      it.carriedTo = 'stop';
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
    case 'check': { // 논의 체크리스트: 책임자와 담당 목회자만 체크
      const it = d.items.find((x) => x.id === a.itemId); if (!it) no('안건을 찾을 수 없습니다.');
      if (ownerOf(d, it).member?.id !== me.id && !me.isPastor) no('이 안건의 책임자만 체크할 수 있어요.');
      const c = it.checklist.find((x) => x.id === a.checkId); if (!c) no('항목을 찾을 수 없습니다.');
      c.done = !!a.done;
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
    members: d.members.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name, title: m.title, unit: m.unit, type: m.type, isPastor: m.isPastor, active: true })),
    meetings: visibleMeetings,
    // 투표: 내 표만. 몇 대 몇·누가 무엇을 찍었는지·회피 사유는 담당 목회자 화면에만
    items: d.items.filter((i) => ids.has(i.meetingId)).map(({ votes, recusals, ...i }) => ({ ...i, myVote: votes[me.id]?.v || '' })),
    tasks: d.tasks,
    comments: d.comments.filter((c) => ids.has(d.items.find((i) => i.id === c.itemId)?.meetingId)),
    proposals: d.proposals.filter((p) => p.by === me.id),
  };
}

export function stripSecrets(d) {
  return { ...d, members: d.members.map(({ linkHash, linkEnc, ...m }) => ({ ...m, hasLink: !!linkHash })) };
}

// 결정되지 않은 안건은 다음 회의로 자동으로 (관리 화면을 열거나 저장할 때마다 확인)
export function autoCarry(d) {
  const nx = nextMeeting(d);
  if (!nx || !unresolvedFor(d, nx.id).length) return false;
  applyAdminOp(d, { type: 'carryOver', meetingId: nx.id });
  return true;
}
