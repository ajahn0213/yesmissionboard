// 관리자: 임원 개인 링크 보기 · 새로 만들기 (예전 링크는 바로 막힘)
import { guardAdmin, json, fail } from '@/lib/auth';
import { ensureLinks, linkOf } from '@/lib/deliver';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const g = await guardAdmin(req); if (g.error) return g.error;
  const { memberId, reset } = await req.json().catch(() => ({}));
  if (!memberId) return fail('임원을 골라 주세요.');
  const d = await ensureLinks([memberId], !!reset);
  const m = d.members.find((x) => x.id === memberId);
  if (!m) return fail('임원을 찾을 수 없습니다.', 404);
  const appUrl = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  return json({ link: linkOf(m, appUrl) });
}
