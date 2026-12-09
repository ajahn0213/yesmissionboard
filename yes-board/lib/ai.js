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
