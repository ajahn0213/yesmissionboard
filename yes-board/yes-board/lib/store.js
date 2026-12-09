// 저장소 (Upstash Redis) — 서버 전용. 다른 YES 앱과 같은 데이터베이스를 써도 되도록 키는 'board:'로 시작
import crypto from 'crypto';
import { Redis } from '@upstash/redis';
import { normalize } from './model';
import { seedDoc } from './seed';
import { sha } from './secure';

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasStore = Boolean(url && token);
const redis = hasStore ? new Redis({ url, token }) : null;
const K = { data: 'board:data', lock: 'board:lock', rl: (k) => 'board:rl:' + k };

function need() { if (!redis) throw new Error('저장소(Upstash Redis)가 연결되지 않았습니다.'); }
const parse = (v) => (v == null ? null : typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return null; } })() : v);

export async function getDoc() {
  need();
  const raw = parse(await redis.get(K.data));
  if (raw) return normalize(raw);
  const d = normalize(seedDoc()); // 처음 한 번: 노션 회의 기록으로 시작
  await redis.set(K.data, JSON.stringify(d), { nx: true });
  return normalize(parse(await redis.get(K.data)) || d);
}

// 동시에 저장해도 덮어쓰지 않도록 잠금
export async function updateDoc(fn) {
  need();
  const id = crypto.randomBytes(8).toString('hex');
  const until = Date.now() + 8000;
  while (!(await redis.set(K.lock, id, { nx: true, px: 15000 }))) {
    if (Date.now() > until) throw new Error('다른 저장이 진행 중입니다. 잠시 뒤 다시 해 주세요.');
    await new Promise((r) => setTimeout(r, 120));
  }
  try {
    const cur = await getDoc();
    const next = normalize(await fn(cur));
    await redis.set(K.data, JSON.stringify(next));
    return next;
  } finally {
    if ((await redis.get(K.lock)) === id) await redis.del(K.lock);
  }
}

export async function rateLimit(bucket, who, limit, windowSec) {
  if (!redis) return true;
  const k = K.rl(`${bucket}:${sha(who).slice(0, 24)}:${Math.floor(Date.now() / 1000 / windowSec)}`);
  const n = await redis.incr(k);
  if (n === 1) await redis.expire(k, windowSec + 5);
  return n <= limit;
}
