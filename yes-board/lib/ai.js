// 안건 AI — 논의 체크리스트 · 후속 작업 (Claude) — 서버 전용
import { callTool, aiReady } from './importer';
import { UNITS, ITEM_KINDS, OUTCOMES, unitName, ownerOf, memberLabel, itemsOf } from './model';

export { aiReady };
// 모델이 배열을 JSON 문자열이나 줄글로 돌려줄 때도 배열로 바꿔 줌
export function asList(v, key) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') return Array.isArray(v[key]) ? v[key] : Object.values(v);
  if (typeof v === 'string') {
    const t = v.trim();
    try { const j = JSON.parse(t); return asList(j, key); } catch {}
    const m = t.match(/\[[\s\S]*\]/); if (m) { try { return asList(JSON.parse(m[0]), key); } catch {} }
    return t.split(/\n+/).map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
  }
  return [];
}
const asItem = (c, textKey) => (typeof c === 'string' ? { [textKey]: c } : c || {});
const UNIT_IDS = UNITS.map((u) => u.id);
const CONTEXT = `당신은 남가주 사랑의교회 YES 청년부(약 215명, 4국: 예배·훈련·선교·친교, 공동체별 순모임) 임원단(YES Mission Board)의 회의 진행을 돕는 사역 행정 비서입니다.
원칙: 임원단 결의는 권고적이며 담당 목회자의 최종 승인으로 효력이 생깁니다. 매뉴얼에 따라 모든 안건은 문서(Narrative·목표·핵심 결과) 중심으로 다루고, 결정은 구체적 책임자와 마감일이 있는 액션으로 이어져야 합니다.
안건에 적힌 사실만 쓰고, 없는 날짜·금액·사람 이름을 지어내지 마세요. 한국어로 짧고 분명하게.`;

const itemText = (doc, it) => {
  const o = ownerOf(doc, it).member;
  return [
    `안건: ${it.title}`, `유형: ${ITEM_KINDS[it.kind].label}`, it.unit && `주관: ${unitName(it.unit)}`, o && `책임자: ${memberLabel(o)}`,
    it.narrative && `현황과 문제점: ${it.narrative}`, it.objective && `목표: ${it.objective}`, it.keyResults && `핵심 결과: ${it.keyResults}`,
    it.support && `필요한 지원: ${it.support}`, it.history && `지난 논의: ${it.history}`,
  ].filter(Boolean).join('\n');
};

export async function makeChecklist(doc, it) {
  const out = await callTool({
    max_tokens: 2000,
    system: CONTEXT + `\n이번 일: 회의 전에 이 안건에서 반드시 논의하거나 결정해야 할 항목을 체크리스트로 만듭니다.
- 4~7개. 각 항목은 회의에서 '예/아니오'나 구체적 답으로 끝낼 수 있는 질문 형태 (예: "12/20 식사 예산 상한을 얼마로 할 것인가?").
- 결정 안건이면 일정·책임자·예산·필요 인원·공지 방식·목회자 승인 필요 여부 중 이 안건에 실제로 필요한 것만 고르세요. 상투적인 항목을 채워 넣지 마세요.
- why에는 왜 이걸 정해야 하는지 한 줄.
- prepNote에는 회의 전에 책임자가 준비해 오면 좋을 정보(숫자·명단·견적 등)를 한두 문장. 없으면 빈 문자열.`,
    messages: [{ role: 'user', content: itemText(doc, it) }],
    tools: [{
      name: 'submit_checklist', description: '논의 체크리스트',
      input_schema: { type: 'object', properties: {
        checklist: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, why: { type: 'string' } }, required: ['text', 'why'] } },
        prepNote: { type: 'string' },
      }, required: ['checklist', 'prepNote'] },
    }],
    tool_choice: { type: 'tool', name: 'submit_checklist' },
  });
  const checklist = asList(out?.checklist, 'checklist').map((c) => asItem(c, 'text')).map((c) => ({ text: String(c.text || c.question || c.item || '').trim(), why: String(c.why || c.reason || '').trim() })).filter((c) => c.text);
  if (!checklist.length) throw new Error('체크리스트를 만들지 못했습니다. 다시 눌러 주세요.');
  return { checklist, prepNote: typeof out?.prepNote === 'string' ? out.prepNote : '' };
}

export async function makeFollowups(doc, it, today) {
  const meeting = doc.meetings.find((m) => m.id === it.meetingId);
  const owner = ownerOf(doc, it).member;
  const existing = doc.tasks.filter((t) => t.itemId === it.id).map((t) => `- ${t.title}`).join('\n');
  const checks = it.checklist.map((c) => `- [${c.done ? 'x' : ' '}] ${c.text}`).join('\n');
  const out = await callTool({
    max_tokens: 2500,
    system: CONTEXT + `\n오늘은 ${today}입니다. 이번 일: 회의에서 논의가 끝난 안건을 보고, 책임자가 다음 회의까지 실제로 해야 할 후속 작업을 순서대로 만듭니다.
- 3~6개. 첫 번째는 회의 직후 바로 할 수 있는 가장 작은 행동. 동사로 끝나는 구체적 문장 (예: "친교국 팀장 3명에게 12/20 식사 담당 요청 메시지 보내기").
- 결정 내용과 논의 요지에 근거하세요. 보류·부결이면 '다음 회의에 다시 올릴 자료 준비' 같은 작업만.
- 목회자 최종 승인이 필요한 결정이면 승인 요청 작업을 넣으세요. 공동체 공지가 필요하면 공지 초안 작업을 넣으세요.
- 마지막 작업은 "다음 임원단 회의에서 진행 상황 보고".
- dueInDays: 오늘부터 며칠 안에 하면 좋은지 (결정에 날짜가 있으면 그 날짜보다 앞서게). 모르면 7.
- unit: 담당 국·공동체 코드 (${UNITS.map((u) => u.id + '=' + u.name).join(', ')}). 보통 안건 주관과 같음.
- 이미 있는 할 일과 겹치지 않게.`,
    messages: [{ role: 'user', content: `${itemText(doc, it)}\n결과: ${OUTCOMES[it.outcome].label}\n결정 내용: ${it.decision || '(없음)'}\n논의 요지: ${it.discussion || '(없음)'}\n체크리스트:\n${checks || '(없음)'}\n회의: ${meeting?.title || ''} ${meeting?.date || ''}\n이미 있는 할 일:\n${existing || '(없음)'}` }],
    tools: [{
      name: 'submit_followups', description: '후속 작업',
      input_schema: { type: 'object', properties: {
        tasks: { type: 'array', items: { type: 'object', properties: {
          title: { type: 'string' }, why: { type: 'string' }, dueInDays: { type: 'integer' }, unit: { type: 'string', enum: UNIT_IDS }, helpers: { type: 'string' },
        }, required: ['title', 'why', 'dueInDays', 'unit', 'helpers'] } },
      }, required: ['tasks'] },
    }],
    tool_choice: { type: 'tool', name: 'submit_followups' },
  });
  const list = asList(out?.tasks, 'tasks').map((t) => asItem(t, 'title')).filter((t) => String(t.title || '').trim());
  if (!list.length) throw new Error('후속 작업을 만들지 못했습니다. 다시 눌러 주세요.');
  const add = (n) => { const t = new Date(today + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + Math.max(0, Math.min(90, n || 7))); return t.toISOString().slice(0, 10); };
  return list.slice(0, 6).map((t) => ({
    title: String(t.title).trim(), why: String(t.why || ''), due: add(Number(t.dueInDays)), unit: UNIT_IDS.includes(t.unit) ? t.unit : it.unit, helpers: t.helpers || '',
    assignees: owner ? [owner.id] : [],
  }));
}

// 결과가 나온 안건 중 아직 후속 작업을 만들지 않은 것
export const needsFollowups = (doc, meetingId) => itemsOf(doc, meetingId).filter((i) => ['passed', 'approved', 'noted'].includes(i.outcome) && !i.followupsAt && i.kind !== 'report');
export const needsChecklist = (doc, meetingId) => itemsOf(doc, meetingId).filter((i) => i.kind !== 'report' && !i.checklist.length && i.title !== '새 안건');

// ---------- 회의록: 안건 + 임원들이 함께 쓴 기록 → 회의록 초안
import { MEMBER_OUTCOMES as M_OUT, TASK_STATUS as T_ST, unitName as uName, fmtDate as fDate, fmtTime as fTime, memberLabel as mLabel, ITEM_KINDS as KINDS } from './model';

export async function makeMinutes(doc, meeting) {
  const items = doc.items.filter((i) => i.meetingId === meeting.id).sort((a, b) => a.order - b.order);
  const notes = (doc.notes || []).filter((n) => n.meetingId === meeting.id);
  const att = doc.members.filter((m) => meeting.attendance.includes(m.id)).map(mLabel).join(', ');
  const general = notes.filter((n) => !n.itemId).map((n) => `  - (${n.name}) ${n.text}`).join('\n');
  const body = items.map((i, k) => {
    const ns = notes.filter((n) => n.itemId === i.id).map((n) => `  - (${n.name}) ${n.text}`).join('\n');
    const ts = doc.tasks.filter((t) => t.itemId === i.id).map((t) => `  - ${t.title} / ${uName(t.unit) || '담당 미정'}${t.due ? ' / ' + t.due : ''}`).join('\n');
    return `[${k + 1}] id=${i.id} · ${KINDS[i.kind]?.label || ''} · ${i.title}
결과: ${i.kind === 'report' ? '보고' : M_OUT[i.outcome]?.label || '미정'}${i.carryCount ? ` (지난 회의에서 ${i.carryCount}회 넘어옴)` : ''}
${i.narrative ? '현황: ' + i.narrative.slice(0, 800) + '\n' : ''}${i.discussion ? '관리자 기록(논의): ' + i.discussion + '\n' : ''}${i.decision ? '관리자 기록(결정): ' + i.decision + '\n' : ''}${i.checklist.length ? '정할 것:\n' + i.checklist.map((c) => `  - [${c.done ? 'x' : ' '}] ${c.text}`).join('\n') + '\n' : ''}임원 기록:
${ns || '  (없음)'}
${ts ? '할 일:\n' + ts : ''}`;
  }).join('\n\n');
  const out = await callTool({
    max_tokens: 6000,
    system: CONTEXT + `\n이번 일: 임원들이 회의 중에 각자 적은 기록을 모아 한 편의 회의록으로 정리합니다.
- 여러 사람이 같은 내용을 적었으면 하나로 합치고, 서로 다르게 적었으면 둘 다 살리되 '의견이 갈렸다'는 식으로 정리하세요.
- 기록에 없는 내용을 지어내지 마세요. 확실하지 않으면 '확인 필요'라고 적으세요.
- 누가 어느 쪽에 투표했는지는 절대 쓰지 마세요. 결과만 씁니다.
- discussion: 이 안건에서 나온 핵심 논의 3~6문장. decision: 결정된 것 한두 문장 (결정이 없으면 빈 문자열). open: 남은 질문 (없으면 빈 문자열).
- summary: 회의 전체를 3~4문장으로. nextSteps: 다음 회의까지 점검할 것 (줄바꿈으로 구분).`,
    messages: [{ role: 'user', content: `회의: ${fDate(meeting.date)} ${meeting.title}${meeting.place ? ' · ' + meeting.place : ''}
회의 목표: ${meeting.purpose || '-'}
출석: ${att || '기록 없음'}
회의 전체에 대한 임원 기록:
${general || '  (없음)'}

안건:
${body}` }],
    tools: [{
      name: 'submit_minutes_doc', description: '회의록',
      input_schema: { type: 'object', properties: {
        summary: { type: 'string' },
        items: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, discussion: { type: 'string' }, decision: { type: 'string' }, open: { type: 'string' } }, required: ['id', 'discussion'] } },
        nextSteps: { type: 'string' },
      }, required: ['summary', 'items'] },
    }],
    tool_choice: { type: 'tool', name: 'submit_minutes_doc' },
  });
  const per = asList(out?.items, 'items').map((x) => asItem(x, 'discussion'));
  const get = (id) => per.find((x) => x.id === id) || {};
  const txt = (v) => (typeof v === 'string' ? v.trim() : '');
  // 사람이 읽는 회의록 (그대로 고쳐 쓸 수 있게 글로)
  const lines = [
    `${meeting.title} 회의록`,
    `일시 ${fDate(meeting.date)}${meeting.time ? ' ' + fTime(meeting.time) : ''}${meeting.place ? ' · 장소 ' + meeting.place : ''}`,
    `출석 ${att || '기록 없음'}`,
    meeting.purpose ? `회의 목표 ${meeting.purpose}` : '',
    '',
    '■ 요약',
    txt(out?.summary) || '-',
  ];
  items.forEach((i, k) => {
    const g = get(i.id);
    const ts = doc.tasks.filter((t) => t.itemId === i.id);
    lines.push('', `■ ${k + 1}. ${i.title}${i.kind === 'report' ? '' : `  [${M_OUT[i.outcome]?.label || '미정'}]`}`);
    if (txt(g.discussion)) lines.push('논의: ' + txt(g.discussion));
    if (txt(g.decision) || i.decision) lines.push('결정: ' + (i.decision || txt(g.decision)));
    if (txt(g.open)) lines.push('남은 질문: ' + txt(g.open));
    ts.forEach((t) => lines.push(`  · 할 일: ${t.title} — ${uName(t.unit) || '담당 미정'}${t.due ? ' · ' + fDate(t.due, false) : ''}`));
  });
  if (txt(out?.nextSteps)) lines.push('', '■ 다음 회의까지', txt(out.nextSteps));
  return { text: lines.filter((l, n) => l !== '' || lines[n - 1] !== '').join('\n').replace(/^\n+/, ''), per };
}

// ---------- 제안서·메모 → 안건 초안 (여러 개면 나눠서)
export async function draftItems(doc, { text, file }) {
  const content = [];
  if (file?.kind === 'pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.data } });
  if (file?.kind === 'image') content.push({ type: 'image', source: { type: 'base64', media_type: file.mime, data: file.data } });
  const members = doc.members.filter((m) => m.active).map((m) => `${m.id}=${memberLabel(m)}(${unitName(m.unit)})`).join(', ');
  content.push({ type: 'text', text: `${file?.name ? `올린 파일: ${file.name}\n` : ''}${file?.text ? `[파일 내용]\n${file.text.slice(0, 60000)}\n\n` : ''}${text ? `[담당 목회자가 적은 메모]\n${text}` : ''}\n\n임원 목록(id=이름): ${members}` });
  const out = await callTool({
    max_tokens: 12000,
    system: CONTEXT + `\n이번 일: 담당 목회자가 대충 적은 메모나 올린 제안서를 읽고, 임원단 회의에 올릴 안건으로 정리합니다.
- 서로 다른 결정이 필요한 주제가 섞여 있으면 안건을 나누세요 (보통 1개, 많아야 4개).
- kind: decision(투표로 정할 것) / discussion(의견을 모을 것) / feedback(피드백 요청) / report(알림·보고만).
- unit은 주관 국·공동체 id (${UNIT_IDS.join(', ')}) 중 하나, 모르면 빈 문자열. ownerId는 임원 목록의 id 중 이 안건을 맡기 알맞은 사람, 분명하지 않으면 빈 문자열.
- narrative: 현황과 문제점 (왜 지금 이 안건인가) 3~6문장. objective: 이 회의에서 얻을 결론 한두 문장. keyResults: 성공했을 때 보이는 결과(줄바꿈). support: 필요한 예산·사람·지원(없으면 빈 문자열).
- checklist: 회의에서 정해야 할 질문 4~7개 (text, why). prepNote: 회의 전 책임자가 준비할 것.
- minutes: 회의에서 쓸 시간(분). 결정 10~20, 보고 5.
- proposalText: 제안서(파일)가 있으면 그 내용을 임원이 읽기 좋게 정리한 전문 (원문의 사실·숫자를 그대로, 제목과 목록 유지, 요약하지 말 것). 메모만 있으면 빈 문자열. 첫 번째 안건에만 넣으세요.
- 원문에 없는 날짜·금액·이름을 지어내지 마세요. 원문이 영어여도 안건은 한국어로.`,
    messages: [{ role: 'user', content }],
    tools: [{
      name: 'submit_agenda_items', description: '안건 초안',
      input_schema: { type: 'object', properties: {
        items: { type: 'array', items: { type: 'object', properties: {
          title: { type: 'string' }, kind: { type: 'string', enum: ['decision', 'discussion', 'feedback', 'report'] }, unit: { type: 'string' }, ownerId: { type: 'string' },
          minutes: { type: 'number' }, narrative: { type: 'string' }, objective: { type: 'string' }, keyResults: { type: 'string' }, support: { type: 'string' },
          checklist: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, why: { type: 'string' } } } },
          prepNote: { type: 'string' }, proposalText: { type: 'string' },
        }, required: ['title', 'kind', 'narrative', 'objective'] } },
      }, required: ['items'] },
    }],
    tool_choice: { type: 'tool', name: 'submit_agenda_items' },
  });
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const items = asList(out?.items, 'items').map((x) => asItem(x, 'title')).filter((x) => str(x.title)).slice(0, 6).map((x) => ({
    title: str(x.title).slice(0, 200),
    kind: ['decision', 'discussion', 'feedback', 'report'].includes(x.kind) ? x.kind : 'discussion',
    unit: UNIT_IDS.includes(x.unit) ? x.unit : '',
    ownerId: doc.members.some((m) => m.id === x.ownerId && m.active) ? x.ownerId : '',
    minutes: Math.max(5, Math.min(60, Math.round(Number(x.minutes) || 15))),
    narrative: str(x.narrative), objective: str(x.objective), keyResults: str(x.keyResults), support: str(x.support),
    checklist: asList(x.checklist, 'checklist').map((c) => asItem(c, 'text')).map((c) => ({ text: str(c.text), why: str(c.why) })).filter((c) => c.text).slice(0, 8),
    prepNote: str(x.prepNote), proposalText: str(x.proposalText),
  }));
  if (!items.length) throw new Error('안건을 만들지 못했어요. 내용을 조금 더 적어 다시 해 주세요.');
  // 파일 원문이 있으면 AI가 정리한 전문이 비어도 원문을 붙임
  if (file?.text && !items[0].proposalText) items[0].proposalText = file.text.slice(0, 20000);
  return items;
}
