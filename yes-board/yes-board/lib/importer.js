// 회의록 글 → 결정·할 일 정리 (Claude) — 서버 전용, ANTHROPIC_API_KEY가 있을 때만
import { UNITS } from './model';

export const aiReady = () => Boolean(process.env.ANTHROPIC_API_KEY);
const MODELS = () => [process.env.ANTHROPIC_MODEL, 'claude-sonnet-5', 'claude-sonnet-4-5'].filter(Boolean);

const UNIT_IDS = UNITS.map((u) => u.id);
const TOOL = {
  name: 'submit_minutes',
  description: '회의록에서 뽑은 안건별 결과와 실행 과제',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            kind: { type: 'string', enum: ['decision', 'discussion', 'feedback', 'report'] },
            unit: { type: 'string', enum: UNIT_IDS, description: '주관 국·공동체. 모르면 all' },
            outcome: { type: 'string', enum: ['open', 'passed', 'held', 'rejected', 'noted'], description: '회의록에 결정이라고 분명히 적힌 것만 passed. 보류·미결은 held. 단순 보고·논의는 noted' },
            decision: { type: 'string', description: '결정된 내용 (결정이 없으면 빈 문자열)' },
            discussion: { type: 'string', description: '논의 요지 2~4문장' },
          },
          required: ['title', 'kind', 'unit', 'outcome', 'decision', 'discussion'],
        },
      },
      tasks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            unit: { type: 'string', enum: UNIT_IDS },
            helpers: { type: 'string', description: '협력 부서·사람 (없으면 빈 문자열)' },
            due: { type: 'string', description: '회의록에 적힌 기한이 있으면 YYYY-MM-DD, 없으면 빈 문자열' },
            itemTitle: { type: 'string', description: '관련 안건 제목 (items의 title 중 하나, 없으면 빈 문자열)' },
          },
          required: ['title', 'unit', 'helpers', 'due', 'itemTitle'],
        },
      },
      openQuestions: { type: 'string', description: '미결 사항·다음 회의 점검 질문' },
    },
    required: ['items', 'tasks', 'openQuestions'],
  },
};

const UNIT_GUIDE = UNITS.map((u) => `${u.id}=${u.name}`).join(', ');

export async function parseMinutes(text, today) {
  const input = await callTool({
    max_tokens: 8000,
    system: `당신은 남가주 사랑의교회 YES 청년부 임원단(YES Mission Board)의 회의록을 정리하는 서기입니다. 오늘은 ${today}입니다.
- 회의록에 실제로 적힌 것만 옮깁니다. 담당자·기한·결정을 지어내지 마세요. "미정", "확인 필요"는 비워 둡니다.
- 내규상 임원단의 가결은 권고적이며 담당 목회자의 최종 승인으로 효력이 생깁니다. 그래서 '결정'으로 적힌 것도 outcome은 passed(승인 대기)로 둡니다.
- 제안·검토 중·방향 논의는 결정이 아닙니다(noted 또는 held).
- 국·공동체 코드: ${UNIT_GUIDE}
- 반드시 submit_minutes 도구로 답하세요.`,
    messages: [{ role: 'user', content: `<minutes>\n${String(text).slice(0, 60000)}\n</minutes>` }],
    tools: [TOOL], tool_choice: { type: 'tool', name: 'submit_minutes' },
  });
  if (!input) throw new Error('회의록을 읽지 못했습니다.');
  const arr = (v) => { if (Array.isArray(v)) return v; if (typeof v === 'string') { try { const j = JSON.parse(v); return Array.isArray(j) ? j : []; } catch { return []; } } return []; };
  return { ...input, items: arr(input.items), tasks: arr(input.tasks), openQuestions: typeof input.openQuestions === 'string' ? input.openQuestions : '' };
}

// Claude에 도구 호출 하나를 보내고 그 입력값을 돌려줌 (모델 이름이 없으면 다음 모델로)
export async function callTool(body, base = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '')) {
  if (!aiReady()) throw new Error('ANTHROPIC_API_KEY가 없습니다.');
  let last;
  for (const model of [...new Set(MODELS())]) {
    const r = await fetch(base + '/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ ...body, model }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return (j.content || []).find((c) => c.type === 'tool_use')?.input || null;
    last = j?.error?.message || `HTTP ${r.status}`;
    if (r.status === 401 || r.status === 403) throw new Error('Anthropic API 키를 확인해 주세요.');
    if (!(r.status === 404 || /model/i.test(last))) break;
  }
  throw new Error('Claude 응답을 받지 못했습니다: ' + last);
}
