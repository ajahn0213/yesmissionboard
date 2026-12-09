// 관리자: 제안서·메모를 올리면 AI가 안건 초안으로 정리 (저장은 화면에서 확인 후)
import { guardAdmin, json, fail } from '@/lib/auth';
import { aiReady, draftItems } from '@/lib/ai';
import { getDoc, rateLimit } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const IMG = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

async function readFile(f) {
  if (!f?.data) return null;
  const name = String(f.name || '제안서').slice(0, 200);
  const ext = name.toLowerCase().split('.').pop();
  const buf = Buffer.from(String(f.data), 'base64');
  if (buf.length > 3.2 * 1024 * 1024) throw new Error('파일이 너무 커요 (3MB까지). PDF로 저장하거나 나눠서 올려 주세요.');
  if (ext === 'pdf' || f.type === 'application/pdf') return { kind: 'pdf', name, data: f.data };
  if (IMG.includes(f.type)) return { kind: 'image', name, mime: f.type, data: f.data };
  if (ext === 'docx') { const mammoth = (await import('mammoth')).default; const r = await mammoth.extractRawText({ buffer: buf }); return { kind: 'text', name, text: r.value }; }
  if (['txt', 'md', 'csv'].includes(ext) || (f.type || '').startsWith('text/')) return { kind: 'text', name, text: buf.toString('utf8') };
  if (ext === 'hwp' || ext === 'hwpx') throw new Error('한글(HWP) 파일은 읽을 수 없어요. PDF로 저장해서 올려 주세요.');
  if (['doc', 'ppt', 'pptx', 'xls', 'xlsx', 'pages', 'key'].includes(ext)) throw new Error('이 형식은 읽을 수 없어요. PDF로 저장해서 올려 주세요. (Word .docx는 바로 돼요)');
  throw new Error('PDF · Word(.docx) · 텍스트 · 사진 파일을 올려 주세요.');
}

export async function POST(req) {
  const g = await guardAdmin(req); if (g.error) return g.error;
  if (!aiReady()) return fail('ANTHROPIC_API_KEY가 있어야 AI로 안건을 만들 수 있어요.', 503);
  if (!(await rateLimit('draft', 'admin', 40, 3600))) return fail('잠시 뒤 다시 해 주세요.', 429);
  const { text, file } = await req.json().catch(() => ({}));
  try {
    const f = await readFile(file);
    if (!f && String(text || '').trim().length < 8) return fail('안건 내용을 몇 줄 적거나 제안서 파일을 올려 주세요.');
    if (f?.kind === 'text' && f.text.trim().length < 20) return fail('파일에서 글을 찾지 못했어요. PDF로 저장해서 올려 주세요.');
    const items = await draftItems(await getDoc(), { text: String(text || '').slice(0, 20000), file: f });
    return json({ items, fileName: f?.name || '' });
  } catch (e) { return fail(e.message || 'AI가 응답하지 않았어요. 잠시 뒤 다시 해 주세요.', 502); }
}
