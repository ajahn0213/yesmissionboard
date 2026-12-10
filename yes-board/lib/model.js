// YES Mission Board — 데이터 모양과 규칙 (서버·화면 공용)
// 근거: YES 청년부 내규 제3장 제3절(임원단), 📗 임원단 회의 운영 매뉴얼

export const UNITS = [
  { id: 'pastor', name: '담당 목회자' },
  { id: 'worship', name: '예배국', en: 'Worship' },
  { id: 'grow', name: '훈련국', en: 'Grow' },
  { id: 'go', name: '선교국', en: 'Go' },
  { id: 'gather', name: '친교국', en: 'Gather' },
  { id: 'praise', name: '찬양팀', en: 'Praise' },
  { id: 'faith', name: '믿음 공동체' },
  { id: 'hope', name: '소망 공동체' },
  { id: 'love', name: '사랑 공동체' },
  { id: 'shalom', name: '샬롬 공동체' },
  { id: 'community', name: '공동체장 전체' },
  { id: 'office', name: '행정·사역 지원' },
  { id: 'all', name: '임원단 전체' },
];
export const unitName = (id) => UNITS.find((u) => u.id === id)?.name || '';
const COMMUNITY_UNITS = ['faith', 'hope', 'love', 'shalom'];

// 내규: Core = 의결 참여, Partner = 자문(발언·자료), Advisory = 지원팀(의결권 없음)
export const MEMBER_TYPES = {
  core: { label: 'Core', desc: '심의·결정 참여 (투표)' },
  partner: { label: 'Partner', desc: '발언·자료 제출 (투표 없음)' },
  advisory: { label: 'Advisory', desc: '지원팀 자문 (투표 없음)' },
};

// 매뉴얼 4장: 결정 유형 = 결정 / 토의 / 피드백 (+ 보고)
export const ITEM_KINDS = {
  decision: { label: '결정', tone: 'red' },
  discussion: { label: '토의', tone: 'blue' },
  feedback: { label: '피드백', tone: 'yellow' },
  report: { label: '보고', tone: 'green' },
};

export const MEETING_STATUS = {
  draft: '준비 중', planned: '예정', live: '진행 중', done: '마침', closed: '정리 완료',
};

// 안건 결과: 내규 — 출석 과반 찬성으로 가결(권고적), 효력은 목회자 최종 승인 시
export const OUTCOMES = {
  open: { label: '논의 전', tone: 'muted' },
  passed: { label: '가결 · 승인 대기', tone: 'yellow' },
  approved: { label: '확정 (목회자 승인)', tone: 'green' },
  rejected: { label: '부결', tone: 'muted' },
  held: { label: '보류', tone: 'blue' },
  noted: { label: '논의 완료', tone: 'blue' },
};

// 국장·공동체장 화면에 보이는 결과 (투표 수·누가 찍었는지는 담당 목회자만)
export const MEMBER_OUTCOMES = {
  open: { label: '논의 전', tone: 'muted' },
  passed: { label: '가결 · 목회자 승인 대기', tone: 'yellow' },
  approved: { label: '승인', tone: 'green' },
  rejected: { label: '반대 (부결)', tone: 'red' },
  held: { label: '보류', tone: 'blue' },
  noted: { label: '논의 완료', tone: 'blue' },
};

export const TASK_STATUS = {
  todo: { label: '할 일', tone: 'muted' },
  doing: { label: '진행 중', tone: 'blue' },
  done: { label: '완료', tone: 'green' },
  blocked: { label: '도움 필요', tone: 'red' },
};

export const VOTES = {
  yes: '찬성', no: '반대', abstain: '기권', recuse: '회피 (이해충돌)',
};

export const uid = () => Math.random().toString(36).slice(2, 10);
const s = (v, max = 200) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, max);
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
const isTime = (t) => /^\d{2}:\d{2}$/.test(String(t || ''));
const okUnit = (u) => (UNITS.some((x) => x.id === u) ? u : '');
const okUrl = (u) => { const x = s(u, 500); return /^https:\/\//i.test(x) ? x : ''; };

export function blankDoc() {
  return {
    v: 1,
    settings: {
      orgName: 'YES Mission Board',
      pastorName: '안정현 목사',
      defaultPlace: '',
      defaultTime: '19:30',
      autoAgenda: true,
      dueReminders: true,
      replyTo: '',
      voteDisplay: 'simple', // simple: 가결·부결·보류만 / level: 전원 찬성·과반 찬성까지
    },
    members: [], meetings: [], items: [], tasks: [], proposals: [], comments: [], notes: [], mailLog: [],
  };
}

export function normMember(m) {
  return {
    id: s(m?.id, 20) || uid(),
    name: s(m?.name, 40),
    title: s(m?.title, 40),
    unit: okUnit(m?.unit) || 'all',
    type: MEMBER_TYPES[m?.type] ? m.type : 'core',
    email: s(m?.email, 120).toLowerCase(),
    phone: s(m?.phone, 30),
    active: m?.active !== false,
    isPastor: !!m?.isPastor,
    linkHash: typeof m?.linkHash === 'string' ? m.linkHash : '',
    linkEnc: typeof m?.linkEnc === 'string' ? m.linkEnc : '',
    tokenVer: Number(m?.tokenVer) || 1,
  };
}

export function normMeeting(m) {
  return {
    id: s(m?.id, 20) || uid(),
    title: s(m?.title, 120) || '임원단 정기회의',
    date: isDate(m?.date) ? m.date : '',
    time: isTime(m?.time) ? m.time : '',
    place: s(m?.place, 120),
    status: MEETING_STATUS[m?.status] ? m.status : 'draft',
    purpose: s(m?.purpose, 1000),
    devotion: s(m?.devotion, 300), // 묵상 본문·기도 인도
    notes: s(m?.notes, 20000),     // 회의 메모·미결 사항
    nextNote: s(m?.nextNote, 300),
    attendance: Array.isArray(m?.attendance) ? [...new Set(m.attendance.map((x) => s(x, 20)))] : [],
    recorder: s(m?.recorder, 40),
    notionUrl: okUrl(m?.notionUrl),
    agendaSentAt: s(m?.agendaSentAt, 40),
    resultSentAt: s(m?.resultSentAt, 40),
    // 함께 쓰는 회의 기록 → 회의록
    notesDone: Array.isArray(m?.notesDone) ? [...new Set(m.notesDone.map((x) => s(x, 20)))] : [],
    minutes: { text: s(m?.minutes?.text, 30000), at: s(m?.minutes?.at, 40), auto: !!m?.minutes?.auto, publishedAt: s(m?.minutes?.publishedAt, 40) },
    createdAt: m?.createdAt || new Date().toISOString(),
  };
}

export function normItem(i) {
  const votes = {};
  if (i?.votes && typeof i.votes === 'object') {
    for (const [k, v] of Object.entries(i.votes)) if (VOTES[v?.v]) votes[s(k, 20)] = { v: v.v, at: s(v.at, 40), by: s(v.by, 20) };
  }
  return {
    id: s(i?.id, 20) || uid(),
    meetingId: s(i?.meetingId, 20),
    order: Number.isFinite(Number(i?.order)) ? Number(i.order) : 0,
    title: s(i?.title, 160) || '새 안건',
    kind: ITEM_KINDS[i?.kind] ? i.kind : 'discussion',
    unit: okUnit(i?.unit),
    presenter: s(i?.presenter, 40),
    // 올린 제안서 (임원도 앱에서 전문을 볼 수 있음)
    proposal: s(i?.proposal, 20000),
    proposalName: s(i?.proposalName, 200),
    minutes: Math.max(0, Math.min(180, Number(i?.minutes) || 0)),
    narrative: s(i?.narrative, 4000),   // 현황과 문제점
    objective: s(i?.objective, 600),
    keyResults: s(i?.keyResults, 1500),
    support: s(i?.support, 1500),       // 필요한 지원·요청
    link: okUrl(i?.link),
    voteOpen: !!i?.voteOpen,
    votes,
    outcome: OUTCOMES[i?.outcome] ? i.outcome : 'open',
    decision: s(i?.decision, 3000),     // 결정 내용 (Decision Log)
    discussion: s(i?.discussion, 8000), // 논의 요지
    approvedAt: s(i?.approvedAt, 40),
    recusals: Array.isArray(i?.recusals) ? i.recusals.map((x) => s(x, 200)).slice(0, 20) : [],
    // 지난 회의에서 결정되지 않아 넘어온 안건
    carriedFrom: s(i?.carriedFrom, 20),
    carriedTo: s(i?.carriedTo, 20),
    firstMeetingId: s(i?.firstMeetingId, 20),
    carryCount: Math.max(0, Math.min(99, Number(i?.carryCount) || 0)),
    history: s(i?.history, 4000),
    // 책임자 + AI 체크리스트·후속 작업
    ownerId: s(i?.ownerId, 20),
    checklist: (Array.isArray(i?.checklist) ? i.checklist : []).slice(0, 12).map((c) => ({ id: s(c?.id, 12) || uid(), text: s(c?.text, 300), why: s(c?.why, 300), done: !!c?.done })).filter((c) => c.text),
    prepNote: s(i?.prepNote, 600),     // 회의 전에 채워야 할 정보 (AI)
    followupsAt: s(i?.followupsAt, 40),
    voteRequestedAt: s(i?.voteRequestedAt, 40),
    resultMailedAt: s(i?.resultMailedAt, 40),
  };
}

export function normTask(t) {
  return {
    id: s(t?.id, 20) || uid(),
    meetingId: s(t?.meetingId, 20),
    itemId: s(t?.itemId, 20),
    title: s(t?.title, 300) || '할 일',
    unit: okUnit(t?.unit),
    helpers: s(t?.helpers, 120),        // 협력 (자유 글)
    assignees: Array.isArray(t?.assignees) ? [...new Set(t.assignees.map((x) => s(x, 20)))].slice(0, 10) : [],
    due: isDate(t?.due) ? t.due : '',
    status: TASK_STATUS[t?.status] ? t.status : 'todo',
    note: s(t?.note, 1000),
    updatedAt: s(t?.updatedAt, 40) || new Date().toISOString(),
    updatedBy: s(t?.updatedBy, 40),
    remindedFor: s(t?.remindedFor, 12),
    ai: !!t?.ai,
    why: s(t?.why, 300),
  };
}

export function normProposal(p) {
  return {
    id: s(p?.id, 20) || uid(),
    by: s(p?.by, 20),
    byName: s(p?.byName, 60),
    unit: okUnit(p?.unit),
    title: s(p?.title, 160),
    kind: ITEM_KINDS[p?.kind] ? p.kind : 'discussion',
    narrative: s(p?.narrative, 4000),
    objective: s(p?.objective, 600),
    keyResults: s(p?.keyResults, 1500),
    support: s(p?.support, 1500),
    link: okUrl(p?.link),
    status: ['new', 'added', 'declined'].includes(p?.status) ? p.status : 'new',
    meetingId: s(p?.meetingId, 20),
    createdAt: s(p?.createdAt, 40) || new Date().toISOString(),
  };
}

export function normalize(d) {
  const b = blankDoc();
  const x = d && typeof d === 'object' ? d : {};
  return {
    v: 1,
    settings: { ...b.settings, ...(x.settings || {}) },
    members: (x.members || []).map(normMember),
    meetings: (x.meetings || []).map(normMeeting),
    items: (x.items || []).map(normItem),
    tasks: (x.tasks || []).map(normTask),
    proposals: (x.proposals || []).map(normProposal),
    comments: (x.comments || []).slice(-2000),
    notes: (x.notes || []).map(normNote).filter((n) => n.text && n.meetingId).slice(-3000),
    mailLog: (x.mailLog || []).slice(-200),
  };
}

// ---------- 투표 집계 (내규: 출석 과반 찬성 / 매뉴얼: 3분의 2 출석)
export function tally(doc, item) {
  const core = doc.members.filter((m) => m.active && m.type === 'core');
  const meeting = doc.meetings.find((m) => m.id === item.meetingId);
  const c = { yes: 0, no: 0, abstain: 0, recuse: 0 };
  for (const [mid, v] of Object.entries(item.votes || {})) if (core.some((m) => m.id === mid)) c[v.v]++;
  const attendedCore = meeting?.attendance?.length ? core.filter((m) => meeting.attendance.includes(m.id)).length : null;
  const voters = c.yes + c.no + c.abstain;
  // 회피는 기준 인원에서 빼기 (출석 기준일 때만 — 투표한 사람 수에는 회피가 이미 빠져 있음)
  const base = Math.max(1, attendedCore != null ? attendedCore - c.recuse : voters);
  const quorumNeed = Math.ceil((core.length * 2) / 3);
  return {
    ...c, voters, coreCount: core.length, attendedCore, base,
    passes: c.yes > base / 2,
    quorumNeed, quorumOk: attendedCore == null ? null : attendedCore >= quorumNeed,
    notVoted: core.filter((m) => !item.votes?.[m.id]).map((m) => m.id),
  };
}

// 결과를 알릴 투표: 투표가 있었고 결과가 정해졌는데 아직 결과 메일이 안 간 안건
export const unmailedResults = (d) => d.items.filter((i) => i.kind === 'decision' && Object.keys(i.votes || {}).length && ['passed', 'approved', 'rejected', 'held'].includes(i.outcome) && !i.resultMailedAt);

// ---------- 투표 결과를 임원에게 말하는 방식 (누가 무엇을 골랐는지는 절대 안 씀)
export function voteResultText(doc, item) {
  if (item.kind !== 'decision' || item.outcome === 'open' || item.outcome === 'noted') return { headline: '', detail: '' };
  const t = tally(doc, item);
  const level = doc.settings?.voteDisplay === 'level' && t.yes > 0;
  const unanimous = t.yes > 0 && t.no === 0 && t.abstain === 0;
  const how = level && ['passed', 'approved'].includes(item.outcome) ? (unanimous ? '전원 찬성으로 ' : '과반 찬성으로 ') : '';
  return {
    passed: { headline: `${how}가결`, detail: '담당 목회자의 최종 승인을 기다리고 있어요.' },
    approved: { headline: `${how}가결 · 최종 승인`, detail: '확정됐어요. 책임자에게 후속 작업이 배정됩니다.' },
    rejected: { headline: '부결', detail: '이번에는 진행하지 않기로 했어요.' },
    held: { headline: '보류', detail: '다음 회의에서 다시 다뤄요.' },
  }[item.outcome] || { headline: '', detail: '' };
}

// ---------- 누가 이 할 일의 담당인가
export function isMine(task, member) {
  if (!member) return false;
  if (task.assignees.includes(member.id)) return true;
  if (!task.unit) return false;
  if (task.unit === member.unit) return true;
  if (task.unit === 'all') return true;
  if (task.unit === 'community' && COMMUNITY_UNITS.includes(member.unit)) return true;
  return false;
}

export const memberLabel = (m) => (m ? `${m.name || m.title || unitName(m.unit)}${m.name && m.title ? ' ' + m.title : ''}` : '');

export function fmtDate(d, withDay = true) {
  if (!isDate(d)) return '';
  const [y, mo, da] = d.split('-').map(Number);
  const wd = ['일', '월', '화', '수', '목', '금', '토'][new Date(Date.UTC(y, mo - 1, da)).getUTCDay()];
  return `${mo}/${da}${withDay ? ` (${wd})` : ''}`;
}
export function fmtTime(t) {
  if (!isTime(t)) return '';
  let [h, m] = t.split(':').map(Number);
  const ap = h < 12 ? '오전' : '오후';
  h = h % 12 || 12;
  return `${ap} ${h}:${String(m).padStart(2, '0')}`;
}
export const meetingWhen = (m) => [fmtDate(m.date), fmtTime(m.time)].filter(Boolean).join(' ');
export const itemsOf = (doc, meetingId) => doc.items.filter((i) => i.meetingId === meetingId).sort((a, b) => a.order - b.order);

// ---------- 이월: 지난 회의에서 아직 결정·마무리되지 않은 안건 (보고 제외)
export function unresolvedFor(doc, meetingId) {
  const target = doc.meetings.find((m) => m.id === meetingId);
  if (!target) return [];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const already = new Set(doc.items.filter((i) => i.meetingId === meetingId).map((i) => i.carriedFrom).filter(Boolean));
  // 넘겨줄 회의: 이 회의보다 앞선 회의 중 끝났거나(정리 완료·결과 보냄) 날짜가 이미 지난 회의
  const before = (m) => !(target.date && m.date && m.date >= target.date);
  const past = (m) => m.id !== meetingId && before(m) && (m.status === 'done' || m.status === 'closed' || (m.date && m.date < today));
  return doc.items
    .filter((i) => i.kind !== 'report' && ['open', 'held'].includes(i.outcome) && !(i.outcome === 'open' && i.voteOpen) && !i.carriedTo && !already.has(i.id))
    .filter((i) => { const m = doc.meetings.find((x) => x.id === i.meetingId); return m && past(m); })
    .sort((a, b) => (doc.meetings.find((m) => m.id === a.meetingId)?.date || '').localeCompare(doc.meetings.find((m) => m.id === b.meetingId)?.date || ''));
}

// ---------- 회의 기록 (임원 모두가 서기): 사람마다 안건별로 한 칸
export function normNote(n) {
  return { id: s(n?.id, 20) || uid(), meetingId: s(n?.meetingId, 20), itemId: s(n?.itemId, 20), by: s(n?.by, 20), name: s(n?.name, 60), text: s(n?.text, 4000), at: s(n?.at, 40) || new Date().toISOString() };
}
// 투표가 열려 있는 안건 (회의 때 결정 못 하고 미룬 것 포함)
export function pendingVotes(doc) {
  return doc.items.filter((i) => i.kind === 'decision' && i.voteOpen && i.outcome === 'open' && doc.meetings.some((m) => m.id === i.meetingId));
}
export function missingVoters(doc, item) {
  return doc.members.filter((m) => m.active && m.type === 'core' && !item.votes?.[m.id]);
}
// 기록 완료 대상: 출석 체크가 있으면 출석자, 없으면 활동 중인 임원 전원
export function scribesOf(doc, meeting) {
  const act = doc.members.filter((m) => m.active);
  return meeting.attendance.length ? act.filter((m) => meeting.attendance.includes(m.id)) : act;
}

// ---------- 다음 회의: 끝나지 않은 회의 중 오늘 이후 가장 가까운 것 (날짜 없으면 맨 뒤)
export function nextMeeting(doc) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return doc.meetings
    .filter((m) => !['done', 'closed'].includes(m.status) && (!m.date || m.date >= today))
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))[0] || null;
}

// ---------- 책임자: 정해 두지 않았으면 그 국·공동체의 Core 임원
export function ownerOf(doc, item) {
  const m = item.ownerId && doc.members.find((x) => x.id === item.ownerId && x.active);
  if (m) return { member: m, auto: false };
  const u = item.unit && (doc.members.find((x) => x.active && x.unit === item.unit && x.type === 'core') || doc.members.find((x) => x.active && x.unit === item.unit));
  return u ? { member: u, auto: true } : { member: null, auto: false };
}
