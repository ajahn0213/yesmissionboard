import { guardAdmin, json, fail, todayLA } from '@/lib/auth';
import { parseMinutes, aiReady } from '@/lib/importer';
import { rateLimit } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(req) {
  const g = await guardAdmin(req); if (g.error) return g.error;
  if (!aiReady()) return fail('ANTHROPIC_API_KEY가 있어야 회의록을 자동으로 정리할 수 있어요.', 503);
  if (!(await rateLimit('import', 'admin', 20, 3600))) return fail('잠시 뒤 다시 해 주세요.', 429);
  const { text } = await req.json().catch(() => ({}));
  if (!text || String(text).trim().length < 30) return fail('회의록 글을 붙여 넣어 주세요.');
  try { return json(await parseMinutes(text, todayLA())); }
  catch (e) { return fail(e.message || '정리하지 못했습니다.', 502); }
}
