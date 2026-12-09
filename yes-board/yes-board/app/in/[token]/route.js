// 개인 링크로 들어오기: 링크 확인 → 로그인 쿠키 → /me
import { NextResponse } from 'next/server';
import { getDoc, hasStore, rateLimit } from '@/lib/store';
import { sha } from '@/lib/secure';
import { setMemberSession, clientIp } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req, { params }) {
  const { token } = await params;
  const bad = NextResponse.redirect(new URL('/me?link=bad', req.url));
  if (!hasStore || !token || token.length < 16) return bad;
  if (!(await rateLimit('in', clientIp(req), 40, 600))) return bad;
  const d = await getDoc();
  const h = sha('in:' + token);
  const m = d.members.find((x) => x.active && x.linkHash === h);
  if (!m) return bad;
  const res = NextResponse.redirect(new URL('/me', req.url));
  res.headers.set('referrer-policy', 'no-referrer');
  setMemberSession(res, m);
  return res;
}
