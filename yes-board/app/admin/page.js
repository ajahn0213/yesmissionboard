import { redirect } from 'next/navigation';
import { adminSession } from '@/lib/auth';
import { hasStore } from '@/lib/store';
import Admin from '@/components/Admin';

export const dynamic = 'force-dynamic';
export const metadata = { title: '임원단 관리' };

export default async function Page() {
  if (!(await adminSession())) redirect('/admin/login');
  if (!hasStore) return <div className="board" style={{ paddingTop: 60 }}><p className="notice warn">Upstash Redis(KV_REST_API_URL, KV_REST_API_TOKEN)가 연결되지 않았습니다.</p></div>;
  return <Admin />;
}
