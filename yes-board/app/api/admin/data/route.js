import { guardAdmin, json, fail } from '@/lib/auth';
import { getDoc, updateDoc, hasStore } from '@/lib/store';
import { applyAdminOp, stripSecrets, autoCarry } from '@/lib/ops';
import { nextMeeting, unresolvedFor } from '@/lib/model';
import { mailReady } from '@/lib/mail';
import { aiReady } from '@/lib/importer';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const g = await guardAdmin(req); if (g.error) return g.error;
  if (!hasStore) return fail('저장소가 연결되지 않았습니다.', 503);
  let doc = await getDoc();
  const nx = nextMeeting(doc);
  if (nx && unresolvedFor(doc, nx.id).length) doc = await updateDoc((x) => { autoCarry(x); return x; });
  return json({ doc: stripSecrets(doc), mail: mailReady(), ai: aiReady(), cron: Boolean(process.env.CRON_SECRET) });
}

export async function POST(req) {
  const g = await guardAdmin(req); if (g.error) return g.error;
  const { ops } = await req.json().catch(() => ({}));
  if (!Array.isArray(ops) || !ops.length || ops.length > 200) return fail('잘못된 요청입니다.');
  try {
    const d = await updateDoc((doc) => { ops.forEach((op) => applyAdminOp(doc, op)); autoCarry(doc); return doc; });
    return json({ doc: stripSecrets(d) });
  } catch (e) { return fail(e.message || '저장하지 못했습니다.', e.status || 400); }
}
