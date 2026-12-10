'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UNITS, MEMBER_TYPES, ITEM_KINDS, MEETING_STATUS, OUTCOMES, TASK_STATUS, VOTES,
  uid, tally, unitName, memberLabel, meetingWhen, itemsOf, fmtDate, fmtTime, unresolvedFor, ownerOf, pendingVotes, missingVoters, scribesOf, unmailedResults, voteResultText,
} from '@/lib/model';
import { Pill, KindPill, OutcomePill, VoteBar, dueLabel, Toast, todayStr } from './ui';

// 새 회의 날짜: 지난 회의와 같은 요일로, 오늘 이후·지난 회의 1주 뒤 이후 첫 날
function nextDate(doc) {
  const la = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const last = doc.meetings.map((m) => m.date).filter(Boolean).sort().pop();
  const d = new Date((last || la) + 'T12:00:00Z');
  const min = new Date(la + 'T12:00:00Z');
  do d.setUTCDate(d.getUTCDate() + 7); while (d < min);
  return d.toISOString().slice(0, 10);
}

const H = { 'content-type': 'application/json', 'x-yes-board': '1' };
async function call(url, body, method = 'POST') {
  const opts = { method, headers: H, body: body ? JSON.stringify(body) : undefined };
  let r;
  // 잠깐 연결이 끊긴 경우 한 번 더 시도
  try { r = await fetch(url, opts); }
  catch { await new Promise((ok) => setTimeout(ok, 900)); try { r = await fetch(url, opts); } catch { throw new Error('서버에 연결하지 못했어요. 주소창 주소를 확인하고 새로고침(F5)한 뒤 다시 해 주세요.'); } }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = '/admin/login'; throw new Error('로그인이 필요합니다.'); }
  if (!r.ok) throw new Error(j.error || '처리하지 못했습니다.');
  return j;
}

export default function Admin() {
  const [doc, setDoc] = useState(null);
  const [flags, setFlags] = useState({});
  const [tab, setTab] = useState('home');
  const [openMeeting, setOpenMeeting] = useState('');
  const [toast, setToast] = useState('');
  const say = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2600); }, []);

  const load = useCallback(async () => {
    try { const j = await fetch('/api/admin/data').then((r) => r.json()); if (j.error) throw new Error(j.error); setDoc(j.doc); setFlags({ mail: j.mail, ai: j.ai, cron: j.cron }); }
    catch (e) { say(e.message); }
  }, [say]);
  useEffect(() => { load(); }, [load]);

  const ops = useCallback(async (list, msg = '저장했습니다') => {
    try { const j = await call('/api/admin/data', { ops: Array.isArray(list) ? list : [list] }); setDoc(j.doc); if (msg) say(msg); return true; }
    catch (e) { say(e.message); return false; }
  }, [say]);
  // AI: 논의 체크리스트 / 후속 작업 — 시간이 좀 걸려서 진행 중 표시
  const [aiBusy, setAiBusy] = useState({});
  const ai = useCallback(async (kind, itemId, again) => {
    const key = kind + itemId; setAiBusy((b) => ({ ...b, [key]: true }));
    const MSG = { checklist: ['AI가 논의 체크리스트를 만드는 중… (10~30초)', '논의 체크리스트를 만들었어요'], followups: ['AI가 책임자 후속 작업을 만드는 중… (10~30초)', '후속 작업을 책임자에게 배정했어요'], minutes: ['AI가 임원 기록을 모아 회의록을 쓰는 중… (20~60초)', '회의록 초안을 만들었어요 — 읽고 고친 뒤 공개해 주세요'] }[kind];
    say(MSG[0]);
    try { const j = await call('/api/admin/ai', kind === 'minutes' ? { kind, meetingId: itemId } : { kind, itemId, again }); setDoc(j.doc); say(MSG[1]); return true; }
    catch (e) { say(e.message); return false; }
    finally { setAiBusy((b) => { const n = { ...b }; delete n[key]; return n; }); }
  }, [say]);
  const mail = useCallback(async (kind, meetingId, memberIds, itemIds) => {
    try {
      const r = await call('/api/admin/mail', { kind, meetingId, memberIds, itemIds });
      say(`${r.sent}명에게 보냈어요${r.failed?.length ? ` · 실패 ${r.failed.join(', ')}` : ''}${r.skipped?.length ? ` · 이메일 없음 ${r.skipped.length}명` : ''}`);
      load();
    } catch (e) { say(e.message); }
  }, [say, load]);

  if (!doc) return <div className="board" style={{ paddingTop: 40 }}><p className="muted">불러오는 중…</p></div>;
  const pending = doc.items.filter((i) => i.outcome === 'passed').length;
  const newProps = doc.proposals.filter((p) => p.status === 'new').length;
  const goMeeting = (id) => { setOpenMeeting(id); setTab('meetings'); };
  const T = (id, label, badge) => <button role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}{badge ? <span className="badge">{badge}</span> : null}</button>;

  return (
    <>
      <div className="stripe" aria-hidden="true"><i /><i /><i /><i /></div>
      <header className="site-head">
        <img src="/brand/yes-mark-ink.png" alt="YES" />
        <span className="name">{doc.settings.orgName}<span>임원단 관리</span></span>
        <span className="grow" />
        <a className="btn small" href="/me">임원 화면</a>
        <button className="btn small ghost" onClick={async () => { await fetch('/api/auth', { method: 'DELETE', headers: H }); location.href = '/admin/login'; }}>로그아웃</button>
      </header>
      <nav className="navbar" role="tablist"><div className="in">
        {T('home', '한눈에')}{T('meetings', '회의')}{T('tasks', '할 일')}{T('decisions', '결정 기록', pending)}{T('proposals', '안건 제안', newProps)}{T('members', '임원')}{T('settings', '설정')}
      </div></nav>
      <main className="board" style={{ paddingTop: 20 }}>
        {tab === 'home' && <Home doc={doc} flags={flags} goMeeting={goMeeting} setTab={setTab} ops={ops} mail={mail} />}
        {tab === 'meetings' && <Meetings doc={doc} ops={ops} mail={mail} ai={ai} aiBusy={aiBusy} flags={flags} say={say} openId={openMeeting} setOpenId={setOpenMeeting} />}
        {tab === 'tasks' && <Tasks doc={doc} ops={ops} />}
        {tab === 'decisions' && <Decisions doc={doc} ops={ops} goMeeting={goMeeting} />}
        {tab === 'proposals' && <Proposals doc={doc} ops={ops} />}
        {tab === 'members' && <Members doc={doc} ops={ops} mail={mail} say={say} />}
        {tab === 'settings' && <Settings doc={doc} ops={ops} flags={flags} />}
      </main>
      <Toast msg={toast} />
    </>
  );
}

/* ================= 한눈에 */
function Home({ doc, flags, goMeeting, setTab, ops, mail }) {
  const today = todayStr();
  const upcoming = doc.meetings.filter((m) => m.status !== 'closed' && m.status !== 'done').sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const next = upcoming[0];
  const voting = doc.items.filter((i) => i.voteOpen && i.outcome === 'open');
  const passed = doc.items.filter((i) => i.outcome === 'passed');
  const open = doc.tasks.filter((t) => t.status !== 'done');
  const late = open.filter((t) => t.due && t.due < today);
  const blocked = open.filter((t) => t.status === 'blocked');
  const byUnit = UNITS.map((u) => ({ u, all: doc.tasks.filter((t) => t.unit === u.id) })).filter((x) => x.all.length);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {(!flags.mail || !flags.cron) && (
        <p className="notice warn">
          {!flags.mail && <>메일 설정(GMAIL_USER·GMAIL_APP_PASSWORD)이 없어 아젠다·결과 메일을 보낼 수 없어요. </>}
          {!flags.cron && <>CRON_SECRET이 없어 아젠다 자동 발송·기한 알림이 꺼져 있어요.</>}
        </p>
      )}
      <div className="cols">
        <section className="panel ink">
          <span className="eyebrow">다음 회의</span>
          {next ? <>
            <h2 style={{ fontSize: 24, fontWeight: 800 }}>{next.title}</h2>
            <p className="muted">{meetingWhen(next) || '날짜 미정'}{next.place ? ` · ${next.place}` : ''} · <b>{MEETING_STATUS[next.status]}</b></p>
            <p className="small">{itemsOf(doc, next.id).length}개 안건 · 결정 {itemsOf(doc, next.id).filter((i) => i.kind === 'decision').length}개 · {itemsOf(doc, next.id).reduce((s, i) => s + (i.minutes || 0), 0)}분</p>
            <p className="small">{next.agendaSentAt ? <>✔ 아젠다 메일 보냄 ({new Date(next.agendaSentAt).toLocaleDateString('ko-KR')})</> : next.status === 'draft' ? '아직 임원에게 공개 전 (준비 중)' : doc.settings.autoAgenda ? '회의 전날 아침 아젠다가 자동으로 나가요' : '아젠다 메일 아직 안 보냄'}</p>
            <div className="row"><button className="btn small primary" onClick={() => goMeeting(next.id)}>회의 열기</button></div>
          </> : <>
            <p className="muted">예정된 회의가 없어요.</p>
            <div className="row"><button className="btn small primary" onClick={async () => { const id = uid(); if (await ops({ type: 'upsert', coll: 'meetings', item: { id, title: '임원단 정기회의', time: doc.settings.defaultTime, place: doc.settings.defaultPlace } })) goMeeting(id); }}>+ 새 회의</button></div>
          </>}
        </section>
        <section className="panel">
          <div className="cols3" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
            <div className="kpi"><b>{voting.length}</b><span>투표 진행 중</span></div>
            <div className="kpi"><b className={passed.length ? 't-yellow' : ''}>{passed.length}</b><span>가결 · 목회자 승인 대기</span></div>
            <div className="kpi"><b>{open.length}</b><span>남은 할 일</span></div>
            <div className="kpi"><b className={late.length ? 't-red' : ''}>{late.length}</b><span>기한 지난 할 일</span></div>
          </div>
          {passed.length > 0 && <button className="btn small" onClick={() => setTab('decisions')}>승인할 결정 보기</button>}
        </section>
      </div>
      {voting.length > 0 && <OpenVotes doc={doc} ops={ops} mail={mail} flags={flags} goMeeting={goMeeting} />}
      {unmailedResults(doc).length > 0 && <ResultsToSend doc={doc} mail={mail} flags={flags} goMeeting={goMeeting} setTab={setTab} />}
      {(late.length > 0 || blocked.length > 0) && (
        <section className="panel">
          <h3>먼저 챙길 일</h3>
          <div className="list">
            {[...blocked, ...late.filter((t) => !blocked.includes(t))].slice(0, 8).map((t) => (
              <div key={t.id} className="row"><Pill tone={t.status === 'blocked' ? 'red' : 'yellow'}>{t.status === 'blocked' ? '도움 필요' : '기한 지남'}</Pill><b className="grow">{t.title}</b><span className="small muted">{unitName(t.unit)}</span>{dueLabel(t.due, t.status)}</div>
            ))}
          </div>
        </section>
      )}
      <section className="panel">
        <h3>국·공동체별 실행 현황</h3>
        <div className="list">
          {byUnit.map(({ u, all }) => {
            const done = all.filter((t) => t.status === 'done').length;
            return (
              <div key={u.id} style={{ display: 'grid', gridTemplateColumns: '130px minmax(0,1fr) 70px', gap: 12, alignItems: 'center' }}>
                <b className="small">{u.name}</b>
                <div className="vote-bar"><i className="y" style={{ width: `${(done / all.length) * 100}%` }} /></div>
                <span className="small muted" style={{ textAlign: 'right' }}>{done}/{all.length}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ================= 회의 */
function Meetings({ doc, ops, mail, ai, aiBusy, flags, say, openId, setOpenId }) {
  const list = [...doc.meetings].sort((a, b) => {
    const rank = (m) => (m.status === 'closed' ? 1 : 0);
    return rank(a) - rank(b) || (b.date || '9999').localeCompare(a.date || '9999');
  });
  const cur = doc.meetings.find((m) => m.id === openId) || list[0];
  async function create() {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const waiting = doc.meetings.find((x) => ['draft', 'planned'].includes(x.status) && (!x.date || x.date >= today));
    if (waiting && !confirm(`아직 시작하지 않은 다음 회의가 있어요: ${fmtDate(waiting.date) || '날짜 미정'} ${waiting.title}\n\n그 회의를 쓰려면 ‘취소’, 새로 만들려면 ‘확인’을 눌러 주세요.\n(새로 만들면 넘어와 있던 안건은 새 회의로 옮겨져요)`)) { setOpenId(waiting.id); return; }
    const id = uid();
    if (await ops({ type: 'upsert', coll: 'meetings', item: { id, title: '임원단 정기회의', date: nextDate(doc), time: doc.settings.defaultTime, place: doc.settings.defaultPlace, status: 'draft' } }, '새 회의를 만들었어요')) {
      // 매뉴얼 3.2 기본 순서
      await ops([
        { type: 'upsert', coll: 'items', item: { id: uid(), meetingId: id, order: 0, title: '묵상과 기도', kind: 'report', unit: 'pastor', minutes: 10 } },
        { type: 'upsert', coll: 'items', item: { id: uid(), meetingId: id, order: 1, title: 'Narrative 보고서 리뷰 (각 국·공동체)', kind: 'report', unit: 'all', minutes: 15 } },
        { type: 'upsert', coll: 'items', item: { id: uid(), meetingId: id, order: 9, title: '결정 및 액션 플랜 정리 · 클로징 기도', kind: 'report', unit: 'pastor', minutes: 10 } },
        { type: 'carryOver', meetingId: id },
        { type: 'pullCarried', meetingId: id },
      ], '');
      setOpenId(id);
    }
  }
  return (
    <div className="layout2">
      <aside className="sidebar">
        <button className="btn small primary" onClick={create}>+ 새 회의</button>
        {list.map((m) => (
          <button key={m.id} className="meeting-card" aria-current={cur?.id === m.id} onClick={() => setOpenId(m.id)}>
            <span className="small"><b>{fmtDate(m.date) || '날짜 미정'}</b> <span className="muted">· {MEETING_STATUS[m.status]}</span></span>
            <span className="small muted">{m.title}{(() => { const n = doc.items.filter((i) => i.meetingId === m.id && i.kind !== 'report' && i.outcome === 'open').length; return n && m.status !== 'closed' ? ` · 남은 안건 ${n}` : ''; })()}</span>
          </button>
        ))}
      </aside>
      {cur ? <MeetingDetail key={cur.id} doc={doc} m={cur} ops={ops} mail={mail} ai={ai} aiBusy={aiBusy} flags={flags} say={say} onDeleted={() => setOpenId('')} /> : <p className="muted">회의를 만들어 주세요.</p>}
    </div>
  );
}

function MeetingDetail({ doc, m, ops, mail, ai, aiBusy, flags, say, onDeleted }) {
  const [f, setF] = useState(m);
  const [importing, setImporting] = useState(false);
  useEffect(() => setF(m), [m]);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const dirty = JSON.stringify(f) !== JSON.stringify(m);
  const items = itemsOf(doc, m.id);
  const looseTasks = doc.tasks.filter((t) => t.meetingId === m.id && !t.itemId);
  const active = doc.members.filter((x) => x.active);
  const core = active.filter((x) => x.type === 'core');
  const attendedCore = core.filter((x) => m.attendance.includes(x.id)).length;
  const quorumNeed = Math.ceil((core.length * 2) / 3);
  const withEmail = active.filter((x) => x.email).length;
  const total = items.reduce((s, i) => s + (i.minutes || 0), 0);

  const save = () => ops({ type: 'upsert', coll: 'meetings', item: f });
  const toggleAtt = (id) => ops({ type: 'upsert', coll: 'meetings', item: { ...m, attendance: m.attendance.includes(id) ? m.attendance.filter((x) => x !== id) : [...m.attendance, id] } }, '');
  const move = (i, dir) => { const ids = items.map((x) => x.id); const j = i + dir; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; ops({ type: 'reorder', ids }, ''); };
  const addItem = () => ops({ type: 'upsert', coll: 'items', item: { id: uid(), meetingId: m.id, order: items.length, title: '새 안건', kind: 'discussion', minutes: 10 } }, '안건을 추가했어요');

  const [info, setInfo] = useState(!m.date);
  const [drafting, setDrafting] = useState(false);
  const [allOpen, setAllOpen] = useState(null);
  const setStatus = (st, msg) => ops({ type: 'upsert', coll: 'meetings', item: { ...m, status: st } }, msg);
  const openCount = items.filter((i) => i.kind !== 'report' && i.outcome === 'open').length;
  const carried = items.filter((i) => i.carriedFrom).length;
  const voting = items.filter((i) => i.voteOpen && i.outcome === 'open').length;
  const STEPS = [['draft', '준비'], ['planned', '임원 공개'], ['live', '회의 중'], ['done', '마침'], ['closed', '결과 보냄']];
  const stepAt = STEPS.findIndex(([k]) => k === m.status);

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="panel ink">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="grow" style={{ display: 'grid', gap: 4 }}>
            <h2 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>{fmtDate(m.date) || '날짜 미정'} {m.title}</h2>
            <span className="muted">{[fmtTime(m.time), m.place].filter(Boolean).join(' · ')}{m.notionUrl && <> · <a href={m.notionUrl} target="_blank" rel="noreferrer">노션 ↗</a></>}</span>
          </div>
          <button className="btn small" onClick={() => setInfo((x) => !x)}>{info ? '닫기' : '회의 정보 수정'}</button>
        </div>

        <ol className="steps" aria-label="회의 진행 단계">
          {STEPS.map(([k, label], n) => <li key={k} className={n < stepAt ? 'done' : n === stepAt ? 'now' : ''}>{label}</li>)}
        </ol>

        <div className="next-step">
          {m.status === 'draft' && <>
            <span className="grow">안건을 정리한 뒤 임원에게 공개하세요. 아젠다 메일을 보내면 자동으로 공개돼요.</span>
            <button className="btn small" onClick={() => setStatus('planned', '임원에게 공개했어요')}>임원에게만 공개</button>
            <button className="btn small primary" disabled={!flags.mail || !items.length} onClick={() => { if (confirm(`${withEmail}명에게 아젠다 메일을 보낼까요? (보내면 임원에게 공개됩니다)`)) mail('agenda', m.id); }}>아젠다 메일 보내기</button>
          </>}
          {m.status === 'planned' && <>
            <span className="grow">{m.agendaSentAt ? `아젠다를 보냈어요 (${new Date(m.agendaSentAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}).` : '임원에게 공개됐어요.'} 회의가 시작되면 눌러 주세요.</span>
            {!m.agendaSentAt && <button className="btn small" disabled={!flags.mail} onClick={() => { if (confirm(`${withEmail}명에게 아젠다 메일을 보낼까요?`)) mail('agenda', m.id); }}>아젠다 메일 보내기</button>}
            <button className="btn small primary" onClick={() => { setStatus('live', '회의를 시작했어요'); setAllOpen(true); }}>▶ 회의 시작</button>
          </>}
          {m.status === 'live' && <>
            <span className="grow">회의 중 · 남은 안건 {openCount}개{voting ? ` · 투표 진행 ${voting}개` : ''}. 임원들은 각자 앱에서 기록해요. 끝나면 ‘회의 마치기’ — 결정 안 된 안건은 다음 회의로, 투표 중인 안건은 메일로 투표를 마저 받아요.</span>
            <button className="btn small primary" onClick={async () => {
              if (!confirm(`회의를 마칠까요?${openCount - voting > 0 ? `\n결정 안 된 안건 ${openCount - voting}개는 다음 회의로 넘어갑니다.` : ''}${voting ? `\n투표 중인 ${voting}개는 메일로 투표를 마저 받아요.` : ''}`)) return;
              if (!(await setStatus('done', '회의를 마쳤어요'))) return;
              if (voting && flags.mail && confirm(`투표 중인 안건 ${voting}개 — 아직 투표 안 한 임원에게 지금 투표 요청 메일을 보낼까요?`)) mail('vote', null, null, items.filter((i) => i.voteOpen && i.outcome === 'open').map((i) => i.id));
            }}>■ 회의 마치기</button>
          </>}
          {m.status === 'done' && <>
            <span className="grow">결과 메일을 보내면 사람마다 ‘내가 맡은 일’과 결정 사항이 갑니다.</span>
            {flags.ai && <button className="btn small" onClick={() => setImporting(true)}>회의록 붙여 넣어 정리</button>}
            <button className="btn small primary" disabled={!flags.mail} onClick={() => { if (confirm(`${withEmail}명에게 회의 결과 메일을 보낼까요?`)) mail('result', m.id); }}>결과 메일 보내기</button>
          </>}
          {m.status === 'closed' && <span className="grow">정리 완료{m.resultSentAt ? ` · 결과 메일 ${new Date(m.resultSentAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}` : ''}.</span>}
        </div>

        {info && <div style={{ display: 'grid', gap: 10, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <label className="field">회의 이름<input value={f.title} onChange={(e) => set('title', e.target.value)} /></label>
          <div className="grid2">
            <label className="field">날짜<input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} /></label>
            <label className="field">시간<input type="time" value={f.time} onChange={(e) => set('time', e.target.value)} /></label>
            <label className="field">장소<input value={f.place} onChange={(e) => set('place', e.target.value)} placeholder="예: KDC 회의실 / Zoom" /></label>
            <label className="field">진행 단계<select value={f.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(MEETING_STATUS).map(([k, v]) => <option key={k} value={k}>{v}{k === 'draft' ? ' (임원에게 안 보임)' : ''}</option>)}</select></label>
          </div>
          <label className="field">회의 목표<textarea value={f.purpose} onChange={(e) => set('purpose', e.target.value)} style={{ minHeight: 60 }} placeholder="이번 회의에서 무엇을 점검·정렬·결정하는가" /></label>
          <div className="grid2">
            <label className="field">묵상 본문 · 기도 인도<input value={f.devotion} onChange={(e) => set('devotion', e.target.value)} placeholder="예: 행 6:1–7 · 친교국장" /></label>
            <label className="field">노션 기록 주소<input value={f.notionUrl} onChange={(e) => set('notionUrl', e.target.value)} placeholder="https://…" /></label>
          </div>
          <div className="row">
            <button className="btn small primary" disabled={!dirty} onClick={async () => { if (await save()) setInfo(false); }}>저장</button>
            <span className="grow" />
            {m.status !== 'draft' && <button className="link small" disabled={!flags.mail} onClick={() => { if (confirm(`${withEmail}명에게 아젠다 메일을 다시 보낼까요?`)) mail('agenda', m.id); }}>아젠다 다시 보내기</button>}
            {m.status === 'closed' && <button className="link small" disabled={!flags.mail} onClick={() => { if (confirm('결과 메일을 다시 보낼까요?')) mail('result', m.id); }}>결과 다시 보내기</button>}
            <button className="btn small ghost danger" onClick={async () => { if (confirm('이 회의와 안건·할 일을 모두 지울까요? 되돌릴 수 없습니다.')) { if (await ops({ type: 'delete', coll: 'meetings', id: m.id }, '지웠습니다')) onDeleted(); } }}>회의 삭제</button>
          </div>
        </div>}
      </section>

      <details className="panel fold" open={m.status === 'live'}>
        <summary><b>출석</b> <span className={'small ' + (attendedCore >= quorumNeed ? 't-green' : 't-muted')}>Core {attendedCore}/{core.length}명 · 정족수 {quorumNeed}명 {attendedCore >= quorumNeed ? '충족' : ''}</span></summary>
        <div className="row">
          {active.map((x) => <button key={x.id} className="chip" aria-pressed={m.attendance.includes(x.id)} onClick={() => toggleAtt(x.id)}>{memberLabel(x)}<small>{MEMBER_TYPES[x.type].label}</small></button>)}
        </div>
      </details>

      {m.status !== 'closed' && <CarryBanner doc={doc} m={m} ops={ops} />}
      <div className="row"><h3 className="grow" style={{ fontSize: 20, fontWeight: 800 }}>안건 {items.length}개 · {total}분{carried > 0 && <span className="small" style={{ fontWeight: 600, marginLeft: 8 }}><Pill tone="yellow">↻ 지난 회의에서 {carried}개</Pill></span>}</h3>
        <button className="link small" onClick={() => setAllOpen((x) => !x)}>{allOpen ? '모두 접기' : '모두 펼치기'}</button>
        {flags.ai && <button className="btn small primary" onClick={() => setDrafting(true)}>✨ 제안서·메모로 안건 만들기</button>}
        <button className={'btn small' + (flags.ai ? '' : ' primary')} onClick={addItem}>+ 빈 안건</button></div>
      {items.map((it, i) => <ItemCard key={it.id} allOpen={allOpen} doc={doc} it={it} ops={ops} ai={ai} mail={mail} aiBusy={aiBusy} flags={flags} onUp={() => move(i, -1)} onDown={() => move(i, 1)} first={i === 0} last={i === items.length - 1} />)}

      <MinutesPanel doc={doc} m={m} ops={ops} ai={ai} aiBusy={aiBusy} flags={flags} />

      <details className="panel fold" open={looseTasks.length > 0}>
        <summary><b>안건과 따로 정한 할 일</b> <span className="small muted">{looseTasks.length}개</span></summary>
        <TaskList doc={doc} tasks={looseTasks} ops={ops} />
        <AddTask doc={doc} base={{ meetingId: m.id }} ops={ops} />
      </details>

      <details className="panel fold" open={!!m.notes}>
        <summary><b>회의 메모 · 미결 사항</b></summary>
        <textarea className="mini-input" style={{ minHeight: 120 }} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="미결 사항, 다음 점검 질문, 회의 중 메모" />
        <div className="grid2">
          <label className="field">다음 회의 안내<input value={f.nextNote} onChange={(e) => set('nextNote', e.target.value)} placeholder="예: 12/18(목) 저녁 7:30 · KDC" /></label>
          <label className="field">기록 담당<input value={f.recorder} onChange={(e) => set('recorder', e.target.value)} /></label>
        </div>
        <div className="row"><button className="btn small primary" disabled={!dirty} onClick={save}>저장</button></div>
      </details>
      {drafting && <DraftModal doc={doc} meeting={m} ops={ops} say={say} onClose={() => setDrafting(false)} />}
      {importing && <ImportModal doc={doc} meeting={m} ops={ops} say={say} onClose={() => setImporting(false)} />}
    </div>
  );
}

function ItemCard({ doc, it, ops, ai, mail, aiBusy = {}, flags = {}, onUp, onDown, first, last, allOpen }) {
  const [edit, setEdit] = useState(it.title === '새 안건');
  const [open, setOpen] = useState(it.title === '새 안건');
  useEffect(() => { if (allOpen != null) setOpen(allOpen); }, [allOpen]);
  const [proxy, setProxy] = useState(false);
  const [f, setF] = useState(it);
  useEffect(() => setF(it), [it]);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const t = tally(doc, it);
  const core = doc.members.filter((m) => m.active && m.type === 'core');
  const tasks = doc.tasks.filter((x) => x.itemId === it.id);
  const comments = doc.comments.filter((c) => c.itemId === it.id);
  const mStatus = doc.meetings.find((x) => x.id === it.meetingId)?.status;
  const [rec, setRec] = useState(() => ['live', 'done', 'closed'].includes(mStatus) || !!(it.discussion || it.decision || tasks.length || comments.length || it.outcome !== 'open'));
  const owner = ownerOf(doc, it);
  const canAi = flags.ai && it.kind !== 'report';
  // 저장하면: 체크리스트가 아직 없으면 AI가 바로 만들어 줌
  const save = async () => {
    if (!(await ops({ type: 'upsert', coll: 'items', item: f }))) return;
    setEdit(false);
    if (canAi && f.kind !== 'report' && !it.checklist.length && f.title.trim() && f.title !== '새 안건') ai('checklist', it.id);
  };
  // 논의가 끝나면(가결·승인·논의 완료): 책임자 후속 작업을 AI가 만들어 배정
  const outcome = async (o) => {
    const ok = await ops({ type: 'outcome', itemId: it.id, outcome: o, decision: f.decision }, o === 'approved' ? '최종 승인했어요' : '결과를 기록했어요');
    if (ok && canAi && ['passed', 'approved', 'noted'].includes(o) && !it.followupsAt) ai('followups', it.id);
    const mt = doc.meetings.find((x) => x.id === it.meetingId);
    if (ok && flags.mail && it.kind === 'decision' && Object.keys(it.votes).length && o !== 'noted' && mt && ['done', 'closed'].includes(mt.status) && confirm(`회의가 끝난 뒤 정해진 결과예요. 임원 전체에게 메일로 알릴까요?\n“${it.title}” — ${voteResultText(doc, { ...it, outcome: o }).headline}`)) mail('voteResult', null, null, [it.id]);
  };
  const aiTasks = tasks.filter((x) => x.ai);
  const voteState = it.kind !== 'decision' ? '' : it.outcome !== 'open' ? '' : it.voteOpen ? 'open' : 'ready';
  const startVote = (toDecision) => ops({ type: 'upsert', coll: 'items', item: { ...it, kind: 'decision', voteOpen: true } }, toDecision ? '투표 안건으로 바꾸고 투표를 열었어요 — 임원 화면에 바로 떠요' : '투표를 열었어요 — 임원 화면에 바로 떠요');
  const ckDone = it.checklist.filter((c) => c.done).length;

  return (
    <article className={'agenda-item k-' + it.kind + (open ? '' : ' folded')}>
      <div className="meta">
        <button className="fold-btn" aria-expanded={open} onClick={() => setOpen((x) => !x)} aria-label={open ? '접기' : '펼치기'}>{open ? '▾' : '▸'}</button>
        <KindPill kind={it.kind} />{it.unit && <span>{unitName(it.unit)}</span>}{it.presenter && <span>· {it.presenter}</span>}{it.minutes ? <span>· {it.minutes}분</span> : null}
        <OutcomePill outcome={it.outcome} />
        {it.carryCount > 0 && <Pill tone="yellow">↻ 이월 {it.carryCount}회 · 처음 {fmtDate(doc.meetings.find((x) => x.id === it.firstMeetingId)?.date, false) || '지난 회의'}</Pill>}
        <span style={{ flex: 1 }} />
        <button className="btn small ghost" onClick={onUp} disabled={first} aria-label="위로">↑</button>
        <button className="btn small ghost" onClick={onDown} disabled={last} aria-label="아래로">↓</button>
        <button className="btn small" onClick={() => { setEdit((x) => !x); setOpen(true); }}>{edit ? '닫기' : '편집'}</button>
      </div>
      {!open ? (
        <button className="fold-title" onClick={() => setOpen(true)}>
          <h4>{it.title}</h4>
          {it.kind !== 'report' && <span className="small muted">
            {owner.member ? `책임자 ${memberLabel(owner.member)}` : <span className="t-red">책임자 없음</span>}
            {it.checklist.length > 0 && ` · 정할 것 ${ckDone}/${it.checklist.length}`}
            {voteState === 'open' && <> · <b className="t-red">투표 중 {t.yes + t.no + t.abstain + t.recuse}/{core.length}</b></>}
            {tasks.length > 0 && ` · 할 일 ${tasks.filter((x) => x.status === 'done').length}/${tasks.length}`}
            {(() => { const n = (doc.notes || []).filter((x) => x.itemId === it.id).length; return n ? ` · 📝 기록 ${n}` : ''; })()}
          </span>}
        </button>
      ) : !edit ? <>
        <h4>{it.title}</h4>
        {it.narrative && <p className="body">{it.narrative}</p>}
        {it.history && <p className="small" style={{ whiteSpace: 'pre-wrap', background: 'var(--tint)', padding: '8px 10px' }}><b>지난 논의</b>{'\n'}{it.history}</p>}
        {(it.objective || it.keyResults) && <p className="small"><b>목표</b> {it.objective}{it.keyResults && <><br /><b>핵심 결과</b> {it.keyResults}</>}</p>}
        {it.support && <p className="small"><b>필요한 지원</b> {it.support}</p>}
        {it.link && <a className="small" href={it.link} target="_blank" rel="noreferrer">참고 자료 ↗</a>}
        {it.proposal && <ProposalView it={it} />}
        {it.kind !== 'report' && <p className="small" style={{ margin: 0 }}><b>책임자</b> {owner.member ? <>{memberLabel(owner.member)}{owner.auto && <span className="muted"> (주관 국·공동체장 — 편집에서 바꿀 수 있어요)</span>}</> : <span className="t-red">아직 없어요 — 편집에서 정해 주세요</span>}</p>}
      </> : (
        <div style={{ display: 'grid', gap: 10 }}>
          <label className="field">안건명<input value={f.title} onChange={(e) => set('title', e.target.value)} /></label>
          <div className="grid2">
            <label className="field">유형<select value={f.kind} onChange={(e) => set('kind', e.target.value)}>{Object.entries(ITEM_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label className="field">주관<select value={f.unit} onChange={(e) => set('unit', e.target.value)}><option value="">—</option>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            <label className="field">책임자 <span className="muted" style={{ fontWeight: 400 }}>(결정 뒤 할 일을 받는 사람)</span><select value={f.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
              <option value="">{(() => { const a = ownerOf(doc, { ...f, ownerId: '' }).member; return a ? `자동 — ${memberLabel(a)}` : '— 정하지 않음'; })()}</option>
              {doc.members.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{memberLabel(m)}</option>)}
            </select></label>
            <label className="field">발표·제안자<input value={f.presenter} onChange={(e) => set('presenter', e.target.value)} /></label>
            <label className="field">시간(분)<input type="number" min="0" max="180" value={f.minutes} onChange={(e) => set('minutes', e.target.value)} /></label>
          </div>
          <label className="field">현황과 문제점 (Narrative)<textarea value={f.narrative} onChange={(e) => set('narrative', e.target.value)} /></label>
          <div className="grid2">
            <label className="field">목표 (Objective)<input value={f.objective} onChange={(e) => set('objective', e.target.value)} /></label>
            <label className="field">필요한 지원<input value={f.support} onChange={(e) => set('support', e.target.value)} /></label>
          </div>
          <label className="field">핵심 결과 (Key Results)<textarea value={f.keyResults} onChange={(e) => set('keyResults', e.target.value)} style={{ minHeight: 70 }} /></label>
          <label className="field">참고 자료 링크<input value={f.link} onChange={(e) => set('link', e.target.value)} placeholder="https://… (구글 문서·노션)" /></label>
          {f.proposal && <label className="field">제안서 전문 <span className="muted" style={{ fontWeight: 400 }}>(임원에게 보여요 · 비우면 안 보여요)</span><textarea value={f.proposal} onChange={(e) => set('proposal', e.target.value)} style={{ minHeight: 140 }} /></label>}
          <div className="row"><button className="btn small primary" onClick={save}>저장</button><span className="grow" /><button className="btn small ghost danger" onClick={() => { if (confirm('이 안건을 지울까요?')) ops({ type: 'delete', coll: 'items', id: it.id }, '지웠습니다'); }}>안건 삭제</button></div>
        </div>
      )}

      {open && <>
      {it.kind !== 'report' && <Checklist it={it} ops={ops} ai={ai} busy={aiBusy['checklist' + it.id]} canAi={canAi} />}

      {/* 투표: 논의 → 투표로 전환 / 투표 시작 / 진행 / 마감 */}
      {it.outcome === 'open' && it.kind !== 'report' && it.kind !== 'decision' && (
        <div className="vote-cta"><span className="grow small">논의가 충분히 됐으면 Core 임원 투표로 결정할 수 있어요.</span><button className="btn small primary" onClick={() => { if (confirm('이 안건을 투표 안건으로 바꾸고 투표를 열까요?\n국장·공동체장 화면에 바로 투표 버튼이 떠요.')) startVote(true); }}>🗳 투표로 전환</button></div>
      )}
      {voteState === 'ready' && (
        <div className="vote-cta"><span className="grow small">투표 전이에요. 논의가 끝나면 투표를 여세요.</span><button className="btn small primary" onClick={() => startVote(false)}>🗳 투표 시작</button></div>
      )}

      {it.kind === 'decision' && (voteState === 'open' || Object.keys(it.votes).length > 0) && (
        <div className="panel" style={{ background: 'var(--tint)', borderColor: 'transparent' }}>
          <div className="row">
            <b className="grow">🗳 투표 {voteState === 'open' ? <span className="t-red">진행 중</span> : <span className="muted">마감</span>}</b>
            {voteState === 'open' && missingVoters(doc, it).length > 0 && <button className="btn small" disabled={!flags.mail} title={it.voteRequestedAt ? '요청 메일 ' + new Date(it.voteRequestedAt).toLocaleDateString('ko-KR') : ''} onClick={() => { if (confirm(`아직 투표 안 한 ${missingVoters(doc, it).map(memberLabel).join(', ')}에게 투표 요청 메일을 보낼까요?`)) mail('vote', null, null, [it.id]); }}>📧 투표 요청{it.voteRequestedAt ? ' (다시)' : ''}</button>}
            {voteState === 'open' && <button className="btn small" onClick={() => ops({ type: 'upsert', coll: 'items', item: { ...it, voteOpen: false } }, '투표를 마감했어요')}>투표 마감</button>}
            {it.outcome === 'open' && !it.voteOpen && <button className="btn small" onClick={() => startVote(false)}>다시 열기</button>}
          </div>
          <VoteBar t={t} />
          <div className="small" style={{ display: 'grid', gap: 2 }}>
            {[['yes', 't-green'], ['no', 't-red'], ['abstain', 't-muted'], ['recuse', 't-muted']].map(([k, tone]) => {
              const who = core.filter((m) => it.votes[m.id]?.v === k);
              return who.length ? <span key={k}><b className={tone}>{VOTES[k]}</b> {who.map((m) => memberLabel(m)).join(', ')}</span> : null;
            })}
            {t.notVoted.length > 0 && <span className="muted"><b>아직</b> {t.notVoted.map((id) => memberLabel(core.find((m) => m.id === id))).join(', ')}</span>}
            <span className="muted">🔒 누가 무엇을 찍었는지는 이 관리 화면에만 보여요. 국장·공동체장에게는 결과(승인·보류·반대)만 보입니다.</span>
          </div>
          <p className="small">{t.attendedCore != null ? <>출석 Core {t.attendedCore}명 기준 </> : <>투표한 사람 기준 </>}과반 = 찬성 {Math.floor(t.base / 2) + 1}표 이상 → {t.passes ? <b className="t-green">가결 요건 충족</b> : <b className="t-muted">아직 미충족</b>}{t.quorumOk === false && <span className="t-red"> · 정족수 미달</span>}</p>
          {it.outcome === 'open' && (t.yes + t.no) > 0 && <div className="row">
            <span className="small grow">투표 결과로 기록:</span>
            <button className={'btn small' + (t.passes ? ' primary' : '')} onClick={() => outcome('passed')}>가결</button>
            <button className="btn small" onClick={() => outcome('rejected')}>부결</button>
            <button className="btn small" onClick={() => outcome('held')}>보류 (다음 회의로)</button>
          </div>}
          <button className="link small" style={{ justifySelf: 'start' }} onClick={() => setProxy((x) => !x)}>{proxy ? '대리 입력 닫기' : '현장 투표 대리 입력 (손 들기·구두 투표)'}</button>
          {proxy && <div className="tscroll"><table className="tbl"><tbody>
            {core.map((m) => (
              <tr key={m.id}><td>{memberLabel(m)}</td><td style={{ width: 150 }}>
                <select className="st-sel" value={it.votes[m.id]?.v || ''} onChange={(e) => ops({ type: 'vote', itemId: it.id, memberId: m.id, v: e.target.value }, '')} aria-label={`${memberLabel(m)} 투표`}>
                  <option value="">—</option>{Object.entries(VOTES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></td></tr>
            ))}
          </tbody></table></div>}
          {it.recusals.length > 0 && <p className="small muted">회피 사유: {it.recusals.map((r) => r.split(':').slice(1).join(':')).join(' / ')}</p>}
        </div>
      )}

{!rec ? (
        <div className="row"><button className="btn small" onClick={() => setRec(true)}>+ 회의 기록 · 결과 · 할 일</button>{comments.length > 0 && <span className="small muted">의견 {comments.length}</span>}</div>
      ) : (<>
      <label className="field">논의 요지<textarea value={f.discussion} onChange={(e) => set('discussion', e.target.value)} style={{ minHeight: 70 }} onBlur={() => f.discussion !== it.discussion && ops({ type: 'upsert', coll: 'items', item: { ...it, discussion: f.discussion } }, '')} /></label>
      <label className="field">{it.kind === 'decision' ? '결정 내용 (Decision Log에 남음)' : '정리 · 결론'}<textarea value={f.decision} onChange={(e) => set('decision', e.target.value)} style={{ minHeight: 70 }} onBlur={() => f.decision !== it.decision && ops({ type: 'upsert', coll: 'items', item: { ...it, decision: f.decision } }, '')} /></label>
      <div className="row">
        <span className="small muted">결과:</span>
        {it.kind === 'decision' ? <>
          <button className="btn small" onClick={() => outcome('passed')}>가결</button>
          <button className="btn small" onClick={() => outcome('rejected')}>부결</button>
          <button className="btn small" onClick={() => outcome('held')}>보류 (다음 회의로)</button>
          <button className="btn small primary" onClick={() => outcome('approved')}>목회자 최종 승인</button>
        </> : <>
          <button className="btn small" onClick={() => outcome('noted')}>논의 완료</button>
          <button className="btn small" onClick={() => outcome('held')}>보류 (다음 회의로)</button>
        </>}
        {it.outcome !== 'open' && <button className="btn small ghost" onClick={() => outcome('open')}>되돌리기</button>}
      </div>

      {comments.length > 0 && <div style={{ display: 'grid', gap: 6 }}>{comments.map((c) => <div key={c.id} className="comment"><b>{c.name}</b> <span className="small muted">{new Date(c.at).toLocaleDateString('ko-KR')}</span><br />{c.text} <button className="link small" onClick={() => ops({ type: 'deleteComment', id: c.id }, '')}>지우기</button></div>)}</div>}

      <div style={{ display: 'grid', gap: 6 }}>
        <div className="row"><b className="small grow">이 안건의 할 일{owner.member && <span className="muted" style={{ fontWeight: 400 }}> · 책임자 {memberLabel(owner.member)}</span>}</b>
          {canAi && ['passed', 'approved', 'noted'].includes(it.outcome) && <button className="btn small" disabled={aiBusy['followups' + it.id]} onClick={() => { if (!aiTasks.length || confirm('AI 후속 작업을 한 번 더 만들까요? (지금 있는 할 일은 그대로 두고 추가돼요)')) ai('followups', it.id, true); }}>{aiBusy['followups' + it.id] ? 'AI가 만드는 중…' : aiTasks.length ? '✨ 후속 작업 다시 제안' : '✨ AI 후속 작업 만들기'}</button>}
        </div>
        {!owner.member && aiTasks.length > 0 && <p className="small t-red">책임자가 없어서 AI 할 일이 아무에게도 배정되지 않았어요. 위 ‘편집’에서 책임자를 정해 주세요.</p>}
        {aiBusy['followups' + it.id] && <p className="small muted">✨ 결정 내용을 보고 책임자가 할 일을 만드는 중이에요…</p>}
        <TaskList doc={doc} tasks={tasks} ops={ops} />
        <AddTask doc={doc} base={{ meetingId: it.meetingId, itemId: it.id, unit: it.unit }} ops={ops} />
      </div>
      </>)}
      {(() => { const mt = doc.meetings.find((x) => x.id === it.meetingId); return mt && mt.status !== 'draft' && it.kind !== 'report' ? <NotesBlock doc={doc} m={mt} itemId={it.id} ops={ops} /> : null; })()}
      {it.carriedFrom && it.outcome === 'open' && <button className="link small" style={{ justifySelf: 'start' }} onClick={() => { if (confirm('이 안건을 이번 회의에서 빼고, 앞으로도 다음 회의로 넘기지 않을까요? (지난 기록은 남아요)')) ops({ type: 'uncarry', itemId: it.id }, '이번 회의에서 뺐어요'); }}>이 안건 빼기 (더는 안 넘김)</button>}
      </>}
    </article>
  );
}

/* ================= 제안서 보기 */
export function ProposalView({ it }) {
  return (
    <details className="proposal">
      <summary>📎 제안서 전문 보기{it.proposalName ? ` — ${it.proposalName}` : ''}</summary>
      <div className="proposal-body">{it.proposal}</div>
    </details>
  );
}

/* ================= 제안서·메모 → 안건 (AI) */
function DraftModal({ doc, meeting, ops, say, onClose }) {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [keep, setKeep] = useState(true);
  const members = doc.members.filter((m) => m.active);
  async function pick(f) {
    if (!f) return setFile(null);
    if (f.size > 3 * 1024 * 1024) { say('파일이 너무 커요 (3MB까지). PDF로 줄이거나 나눠 주세요.'); return; }
    const data = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = bad; r.readAsDataURL(f); });
    setFile({ name: f.name, type: f.type, data });
  }
  async function run() {
    setBusy(true);
    try { const r = await call('/api/admin/draft', { text, file }); setRes(r.items.map((x) => ({ ...x, pick: true }))); }
    catch (e) { say(e.message); } finally { setBusy(false); }
  }
  const upd = (k, key, val) => setRes((list) => list.map((x, n) => (n === k ? { ...x, [key]: val } : x)));
  async function add() {
    const list = itemsOf(doc, meeting.id);
    let at = list.findIndex((x) => /클로징|결정 및 액션/.test(x.title)); if (at < 0) at = list.length;
    const chosen = res.filter((x) => x.pick);
    const newOnes = chosen.map((x, n) => ({ id: uid(), meetingId: meeting.id, title: x.title, kind: x.kind, unit: x.unit, ownerId: x.ownerId, minutes: x.minutes, narrative: x.narrative, objective: x.objective, keyResults: x.keyResults, support: x.support, prepNote: x.prepNote,
      checklist: x.checklist.map((c) => ({ id: uid(), text: c.text, why: c.why, done: false })),
      proposal: keep ? x.proposalText : '', proposalName: keep && x.proposalText ? (file?.name || '') : '', voteOpen: false }));
    const ordered = [...list.slice(0, at), ...newOnes, ...list.slice(at)];
    const opsList = ordered.map((x, k) => ({ type: 'upsert', coll: 'items', item: { ...x, order: k } }));
    if (await ops(opsList, `안건 ${newOnes.length}개를 넣었어요`)) onClose();
  }
  return (
    <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="제안서로 안건 만들기" style={{ maxWidth: 820 }}>
        <h3>✨ 제안서·메모로 안건 만들기</h3>
        {!res ? <>
          <p className="small muted" style={{ margin: 0 }}>대충 적어도 돼요. 제안서 파일을 올리면 AI가 읽고 제목·현황·목표·정할 것·책임자까지 안건으로 정리해요. 주제가 여러 개면 나눠 줘요. 저장 전에 고칠 수 있어요.</p>
          <textarea style={{ minHeight: 160 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={'예) 봄텀 수련회 장소 두 곳 견적 받음. A 빅베어 1인 $180, B 팜스프링스 $150. 3월 말 아니면 4월 초. 친교국이 맡아야 할 듯. 예산 결정 필요'} />
          <label className="field">제안서 파일 <span className="muted" style={{ fontWeight: 400 }}>(PDF · Word .docx · 텍스트 · 사진 / 3MB까지 · 선택)</span>
            <input type="file" accept=".pdf,.docx,.txt,.md,image/*" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {file && <p className="small" style={{ margin: 0 }}>📎 {file.name}</p>}
          <div className="row">
            <button className="btn small primary" disabled={busy || (!file && text.trim().length < 8)} onClick={run}>{busy ? 'AI가 읽고 정리하는 중… (20~60초)' : '✨ 안건으로 정리하기'}</button>
            <button className="btn small" disabled={busy} onClick={onClose}>닫기</button>
          </div>
        </> : <>
          <p className="small muted" style={{ margin: 0 }}>안건 {res.length}개로 정리했어요. 고칠 곳은 고치고, 넣을 것만 골라 주세요.</p>
          {res.map((x, k) => (
            <div key={k} className="panel" style={{ display: 'grid', gap: 8, opacity: x.pick ? 1 : 0.5 }}>
              <div className="row">
                <input type="checkbox" checked={x.pick} onChange={(e) => upd(k, 'pick', e.target.checked)} aria-label="이 안건 넣기" />
                <input className="grow" style={{ fontWeight: 800, fontSize: 16 }} value={x.title} onChange={(e) => upd(k, 'title', e.target.value)} aria-label="안건 제목" />
              </div>
              <div className="grid2">
                <label className="field">유형<select value={x.kind} onChange={(e) => upd(k, 'kind', e.target.value)}>{Object.entries(ITEM_KINDS).map(([id, v]) => <option key={id} value={id}>{v.label}</option>)}</select></label>
                <label className="field">주관<select value={x.unit} onChange={(e) => upd(k, 'unit', e.target.value)}><option value="">—</option>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
                <label className="field">책임자<select value={x.ownerId} onChange={(e) => upd(k, 'ownerId', e.target.value)}><option value="">{(() => { const a = ownerOf(doc, { unit: x.unit, ownerId: '' }).member; return a ? `자동 — ${memberLabel(a)}` : '— 정하지 않음'; })()}</option>{members.map((m) => <option key={m.id} value={m.id}>{memberLabel(m)}</option>)}</select></label>
                <label className="field">시간(분)<input type="number" min="5" max="60" value={x.minutes} onChange={(e) => upd(k, 'minutes', Number(e.target.value) || 10)} /></label>
              </div>
              <label className="field">현황과 문제점<textarea value={x.narrative} onChange={(e) => upd(k, 'narrative', e.target.value)} style={{ minHeight: 90 }} /></label>
              <label className="field">이번 회의 목표<textarea value={x.objective} onChange={(e) => upd(k, 'objective', e.target.value)} style={{ minHeight: 50 }} /></label>
              {x.checklist.length > 0 && <div className="small"><b>이 안건에서 정할 것</b><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{x.checklist.map((c, n) => <li key={n}>{c.text}</li>)}</ul></div>}
              {x.prepNote && <p className="small" style={{ margin: 0 }}><b>책임자 준비</b> {x.prepNote}</p>}
              {x.proposalText && <details className="proposal"><summary>📎 정리된 제안서 전문 ({x.proposalText.length.toLocaleString()}자)</summary><div className="proposal-body">{x.proposalText}</div></details>}
            </div>
          ))}
          {res.some((x) => x.proposalText) && <label className="check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />제안서 전문도 임원에게 보여 주기 (안건 안 ‘📎 제안서 보기’)</label>}
          <div className="row">
            <button className="btn small primary" disabled={!res.some((x) => x.pick && x.title.trim())} onClick={add}>골라서 이 회의에 넣기 ({res.filter((x) => x.pick).length})</button>
            <button className="btn small" onClick={() => setRes(null)}>다시 하기</button>
            <span className="grow" /><button className="btn small" onClick={onClose}>닫기</button>
          </div>
        </>}
      </div>
    </div>
  );
}

/* ================= 투표 결과 알리기 */
function ResultsToSend({ doc, mail, flags, goMeeting }) {
  const items = unmailedResults(doc);
  return (
    <section className="panel">
      <div className="row">
        <h3 className="grow">📮 아직 알리지 않은 투표 결과 <span className="muted" style={{ fontWeight: 600, fontSize: 14 }}>· {items.length}건</span></h3>
        <button className="btn small primary" disabled={!flags.mail} onClick={() => { if (confirm(`임원 전체에게 투표 결과 ${items.length}건을 메일로 보낼까요?\n(결과만 가요 — 누가 무엇을 골랐는지·표 수는 보내지 않아요)`)) mail('voteResult'); }}>임원 전체에게 결과 메일</button>
      </div>
      <div className="list">{items.map((i) => (
        <div key={i.id} className="row">
          <b className="small" style={{ minWidth: 150 }}>{voteResultText(doc, i).headline}</b>
          <button className="link grow" style={{ textAlign: 'left' }} onClick={() => goMeeting(i.meetingId)}>{i.title}</button>
        </div>
      ))}</div>
      <p className="small muted" style={{ margin: 0 }}>메일에는 이렇게 보여요: 결과(가결·부결·보류) · 결정 내용 · 책임자 · 받는 사람이 할 일. 표시 방식은 [설정 → 투표 결과 알리는 방식]에서 바꿀 수 있어요. 회의 결과 메일로 이미 나간 안건은 여기 안 떠요.</p>
    </section>
  );
}

/* ================= 미뤄진 투표 (회의 밖에서 메일로 받는 투표) */
function OpenVotes({ doc, ops, mail, flags, goMeeting }) {
  const items = pendingVotes(doc);
  const core = doc.members.filter((m) => m.active && m.type === 'core');
  const missingAll = new Set(items.flatMap((i) => missingVoters(doc, i).map((m) => m.id)));
  return (
    <section className="panel" style={{ borderColor: 'var(--red)' }}>
      <div className="row">
        <h3 className="grow">🗳 투표 진행 중 <span className="muted" style={{ fontWeight: 600, fontSize: 14 }}>· {items.length}건</span></h3>
        <button className="btn small primary" disabled={!flags.mail || !missingAll.size} onClick={() => { if (confirm(`아직 투표 안 한 Core 임원 ${missingAll.size}명에게 투표 요청 메일을 보낼까요?\n(사람마다 남은 안건만 한 통으로 묶어서 가요)`)) mail('vote'); }}>📧 안 한 사람에게 투표 요청 ({missingAll.size}명)</button>
      </div>
      <div className="list">
        {items.map((i) => {
          const t = tally(doc, i); const miss = missingVoters(doc, i); const mt = doc.meetings.find((m) => m.id === i.meetingId);
          return (
            <div key={i.id} style={{ display: 'grid', gap: 6 }}>
              <div className="row">
                <button className="link grow" style={{ textAlign: 'left', fontWeight: 800 }} onClick={() => goMeeting(i.meetingId)}>{i.title}</button>
                <span className="small muted">{fmtDate(mt?.date) || ''} {mt?.title}</span>
              </div>
              <VoteBar t={t} />
              <span className="small">투표 {core.length - miss.length}/{core.length}명 · 찬성 {t.yes} 반대 {t.no} 기권 {t.abstain}{t.recuse ? ` 회피 ${t.recuse}` : ''} · {t.passes ? <b className="t-green">가결 요건 충족</b> : <span className="muted">아직 미충족</span>}
                {miss.length > 0 && <span className="muted"> · 아직: {miss.map(memberLabel).join(', ')}</span>}
                {i.voteRequestedAt && <span className="muted"> · 요청 메일 {new Date(i.voteRequestedAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</span>}</span>
              <div className="row">
                {[['passed', '가결', '가결로 기록했어요'], ['rejected', '부결', '부결로 기록했어요'], ['held', '보류 (다음 회의로)', '보류 — 다음 회의로 넘어가요']].map(([o, label, msg]) => (
                  <button key={o} className={'btn small' + (o === 'passed' && t.passes ? ' primary' : '')} onClick={async () => {
                    if (!(await ops({ type: 'outcome', itemId: i.id, outcome: o }, msg))) return;
                    if (flags.mail && confirm(`임원 전체에게 결과를 메일로 알릴까요?\n“${i.title}” — ${voteResultText(doc, { ...i, outcome: o }).headline}\n(누가 무엇을 골랐는지는 보내지 않아요)`)) mail('voteResult', null, null, [i.id]);
                  }}>{label}</button>
                ))}
                {miss.length > 0 && <button className="link small" disabled={!flags.mail} onClick={() => { if (confirm(`${miss.map(memberLabel).join(', ')}에게 이 안건 투표 요청 메일을 보낼까요?`)) mail('vote', null, null, [i.id]); }}>이 안건만 요청</button>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="small muted" style={{ margin: 0 }}>투표가 열려 있는 안건은 회의가 끝나도 다음 회의로 넘어가지 않고 여기서 기다려요. 결과를 기록하면 끝나고, ‘보류’를 누르면 다음 회의 안건으로 올라가요.</p>
    </section>
  );
}

/* ================= 함께 쓰는 회의 기록 (모든 임원이 서기) */
function NotesBlock({ doc, m, itemId, ops, compact }) {
  const notes = (doc.notes || []).filter((n) => n.meetingId === m.id && n.itemId === (itemId || ''));
  const mine = notes.find((n) => n.by === 'admin');
  const [text, setText] = useState(mine?.text || '');
  useEffect(() => setText(mine?.text || ''), [mine?.text]);
  const others = notes.filter((n) => n.by !== 'admin');
  const locked = !!m.minutes.publishedAt;
  return (
    <div className="notes">
      <b className="small">📝 임원 기록 {others.length > 0 && <span className="muted" style={{ fontWeight: 400 }}>· {others.length}명</span>}</b>
      {others.map((n) => <div key={n.id} className="note"><span className="small muted">{n.name} · {new Date(n.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span><div style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div></div>)}
      {!others.length && !compact && <span className="small muted">아직 기록한 임원이 없어요.</span>}
      {!locked && <div style={{ display: 'grid', gap: 6 }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="내 기록 (담당 목회자 이름으로 남아요)" style={{ minHeight: 60 }} />
        {text !== (mine?.text || '') && <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => ops({ type: 'note', meetingId: m.id, itemId: itemId || '', text }, '기록했어요')}>기록 저장</button>}
      </div>}
    </div>
  );
}

function MinutesPanel({ doc, m, ops, ai, aiBusy, flags }) {
  const scribes = scribesOf(doc, m);
  const done = scribes.filter((x) => m.notesDone.includes(x.id));
  const notes = (doc.notes || []).filter((n) => n.meetingId === m.id);
  const writers = new Set(notes.map((n) => n.by));
  const [text, setText] = useState(m.minutes.text);
  useEffect(() => setText(m.minutes.text), [m.minutes.text]);
  const busy = aiBusy['minutes' + m.id];
  return (
    <details className="panel fold" open={['live', 'done', 'closed'].includes(m.status)}>
      <summary><b>📝 회의록</b> <span className="small muted">기록 {writers.size}명 · 다 적었어요 {done.length}/{scribes.length}{m.minutes.publishedAt ? ' · 공개됨' : m.minutes.text ? ' · 초안' : ''}</span></summary>
      <p className="small muted" style={{ margin: 0 }}>임원 모두가 서기예요. 각자 앱에서 안건마다 기록하고 ‘다 적었어요’를 누르면, {scribes.length}명이 다 누른 순간 AI가 회의록 초안을 자동으로 만들어요. 기다리지 않고 지금 만들 수도 있어요.</p>
      <div className="row" style={{ gap: 6 }}>
        {scribes.map((x) => <span key={x.id} className={'pill t-' + (m.notesDone.includes(x.id) ? 'green' : writers.has(x.id) ? 'yellow' : 'muted')} title={m.notesDone.includes(x.id) ? '다 적었어요' : writers.has(x.id) ? '적는 중' : '아직'}>{m.notesDone.includes(x.id) ? '✔ ' : ''}{memberLabel(x)}</span>)}
      </div>
      <NotesBlock doc={doc} m={m} itemId="" ops={ops} compact />
      <div className="row">
        {flags.ai && <button className="btn small primary" disabled={busy || !notes.length && !doc.items.some((i) => i.meetingId === m.id && (i.discussion || i.decision))} onClick={() => { if (!m.minutes.text || confirm('지금 회의록을 지우고 AI가 새로 만들까요?')) ai('minutes', m.id); }}>{busy ? 'AI가 회의록을 쓰는 중…' : m.minutes.text ? '✨ 회의록 다시 만들기' : '✨ AI로 회의록 만들기'}</button>}
        <span className="grow" />
        {m.minutes.text && <button className="link small" onClick={() => navigator.clipboard?.writeText(m.minutes.text).then(() => alert('복사했어요. 노션에 붙여 넣으세요.'))}>복사 (노션용)</button>}
      </div>
      {busy && <p className="small muted" style={{ margin: 0 }}>✨ 임원들의 기록을 모아 정리하는 중이에요… (20~60초)</p>}
      {(m.minutes.text || text) && <>
        <textarea value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 360, fontSize: 14, lineHeight: 1.6 }} aria-label="회의록" />
        <div className="row">
          <button className="btn small" disabled={text === m.minutes.text} onClick={() => ops({ type: 'minutes', meetingId: m.id, text }, '회의록을 저장했어요')}>저장</button>
          <span className="grow small muted">{m.minutes.at && `${m.minutes.auto ? '자동 ' : ''}초안 ${new Date(m.minutes.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}</span>
          {m.minutes.publishedAt
            ? <button className="btn small" onClick={() => ops({ type: 'minutes', meetingId: m.id, publish: false }, '공개를 거뒀어요 — 임원들이 다시 기록을 고칠 수 있어요')}>공개 거두기</button>
            : <button className="btn small primary" onClick={() => { if (confirm('회의록을 임원 모두에게 공개할까요?\n공개하면 임원 기록은 더 고칠 수 없어요.')) ops({ type: 'minutes', meetingId: m.id, text, publish: true }, '회의록을 공개했어요'); }}>임원에게 공개</button>}
        </div>
      </>}
    </details>
  );
}

/* ================= 논의 체크리스트 */
function Checklist({ it, ops, ai, busy, canAi }) {
  const [add, setAdd] = useState('');
  const put = (checklist, msg = '') => ops({ type: 'upsert', coll: 'items', item: { ...it, checklist } }, msg);
  const done = it.checklist.filter((c) => c.done).length;
  return (
    <div className="checklist">
      <div className="row">
        <b className="grow">이 안건에서 정할 것 {it.checklist.length > 0 && <span className="muted" style={{ fontWeight: 400 }}>· {done}/{it.checklist.length}</span>}</b>
        {canAi && <button className="btn small" disabled={busy} onClick={() => { if (!it.checklist.length || confirm('지금 체크리스트를 지우고 AI가 새로 만들까요?')) ai('checklist', it.id); }}>{busy ? 'AI가 만드는 중…' : it.checklist.length ? '✨ 다시 만들기' : '✨ AI로 만들기'}</button>}
      </div>
      {busy && <p className="small muted" style={{ margin: 0 }}>✨ 안건 내용을 읽고 회의에서 정해야 할 것들을 뽑는 중이에요…</p>}
      {!busy && !it.checklist.length && <p className="small muted" style={{ margin: 0 }}>{canAi ? '안건 내용(현황·목표)을 적고 저장하면 AI가 자동으로 만들어요.' : '회의에서 정할 것을 직접 적어 두세요.'}</p>}
      {it.checklist.map((c) => (
        <div key={c.id} className="ck-row">
          <label className="check"><input type="checkbox" checked={c.done} onChange={(e) => put(it.checklist.map((x) => (x.id === c.id ? { ...x, done: e.target.checked } : x)))} />
            <span><span style={c.done ? { textDecoration: 'line-through', color: 'var(--muted)' } : null}>{c.text}</span>{c.why && <span className="small muted" style={{ display: 'block', fontWeight: 400 }}>{c.why}</span>}</span></label>
          <button className="link small" aria-label="항목 지우기" onClick={() => put(it.checklist.filter((x) => x.id !== c.id))}>×</button>
        </div>
      ))}
      {it.prepNote && <p className="small" style={{ margin: 0, padding: '8px 10px', background: '#fff5d9' }}><b>책임자가 회의 전 준비할 것</b> {it.prepNote}</p>}
      <div className="row">
        <input className="grow" value={add} onChange={(e) => setAdd(e.target.value)} placeholder="직접 추가 (예: 예산 상한은?)" onKeyDown={(e) => { if (e.key === 'Enter' && add.trim()) { put([...it.checklist, { id: uid(), text: add.trim(), why: '', done: false }]); setAdd(''); } }} style={{ minWidth: 0 }} />
        <button className="btn small" disabled={!add.trim()} onClick={() => { put([...it.checklist, { id: uid(), text: add.trim(), why: '', done: false }]); setAdd(''); }}>추가</button>
      </div>
    </div>
  );
}

/* ================= 할 일 */
function TaskList({ doc, tasks, ops, showMeeting }) {
  const [open, setOpen] = useState(null);
  if (!tasks.length) return <p className="small muted">아직 없어요.</p>;
  return (
    <div className="list">
      {tasks.map((t) => (
        <div key={t.id} className={'task' + (t.status === 'done' ? ' done' : '')}>
          <button className="chk" aria-label={t.status === 'done' ? '완료 취소' : '완료'} onClick={() => ops({ type: 'upsert', coll: 'tasks', item: { ...t, status: t.status === 'done' ? 'todo' : 'done', updatedBy: '담당 목회자', updatedAt: new Date().toISOString() } }, '')}>{t.status === 'done' ? '✓' : ''}</button>
          <div style={{ display: 'grid', gap: 2 }}>
            <span className="title">{t.ai && <span className="ai-tag" title="AI가 제안한 후속 작업 — 필요 없으면 지우거나 고쳐 주세요">✨ AI</span>}{t.title}</span>
            {t.why && <span className="small muted">{t.why}</span>}
            <span className="small muted">{unitName(t.unit) || '담당 미정'}{t.assignees.length ? ' · ' + t.assignees.map((id) => memberLabel(doc.members.find((m) => m.id === id))).join(', ') : ''}{t.helpers ? ` · 협력 ${t.helpers}` : ''}{showMeeting && t.meetingId ? ` · ${doc.meetings.find((m) => m.id === t.meetingId)?.title || ''}` : ''}</span>
            {t.note && <span className="small">💬 {t.note}{t.updatedBy ? <span className="muted"> — {t.updatedBy}</span> : null}</span>}
          </div>
          <div style={{ display: 'grid', gap: 4, justifyItems: 'end' }}>
            <select className="st-sel" value={t.status} onChange={(e) => ops({ type: 'upsert', coll: 'tasks', item: { ...t, status: e.target.value, updatedBy: '담당 목회자', updatedAt: new Date().toISOString() } }, '')} aria-label="상태">
              {Object.entries(TASK_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            {dueLabel(t.due, t.status)}
            <button className="link small" onClick={() => setOpen(t)}>편집</button>
          </div>
        </div>
      ))}
      {open && <TaskModal doc={doc} t={open} ops={ops} onClose={() => setOpen(null)} />}
    </div>
  );
}

function AddTask({ doc, base, ops }) {
  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState(base.unit || '');
  const [due, setDue] = useState('');
  const add = async () => { if (!title.trim()) return; if (await ops({ type: 'upsert', coll: 'tasks', item: { id: uid(), ...base, title, unit, due } }, '할 일을 추가했어요')) { setTitle(''); setDue(''); } };
  return (
    <div className="row" style={{ gap: 6 }}>
      <input className="mini-input" style={{ flex: '2 1 220px', width: 'auto' }} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="+ 할 일 (예: 12/20 질문지 1장 만들기)" aria-label="새 할 일" />
      <select className="mini-input" style={{ flex: '1 1 120px', width: 'auto' }} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="담당"><option value="">담당</option>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      <input className="mini-input" type="date" style={{ flex: '0 1 150px', width: 'auto' }} value={due} onChange={(e) => setDue(e.target.value)} aria-label="기한" />
      <button className="btn small" onClick={add}>추가</button>
    </div>
  );
}

function TaskModal({ doc, t, ops, onClose }) {
  const [f, setF] = useState(t);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const active = doc.members.filter((m) => m.active);
  return (
    <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="할 일 편집">
        <label className="field">할 일<input value={f.title} onChange={(e) => set('title', e.target.value)} /></label>
        <div className="grid2">
          <label className="field">담당 국·공동체<select value={f.unit} onChange={(e) => set('unit', e.target.value)}><option value="">—</option>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label className="field">기한<input type="date" value={f.due} onChange={(e) => set('due', e.target.value)} /></label>
          <label className="field">상태<select value={f.status} onChange={(e) => set('status', e.target.value)}>{Object.entries(TASK_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label className="field">협력<input value={f.helpers} onChange={(e) => set('helpers', e.target.value)} placeholder="예: 행정 · 디자인" /></label>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 6 }}>
          <legend className="small" style={{ fontWeight: 700, marginBottom: 6 }}>맡은 사람 (선택 — 비우면 담당 국·공동체 전원에게 보여요)</legend>
          <div className="row">{active.map((m) => <button key={m.id} type="button" className="chip" aria-pressed={f.assignees.includes(m.id)} onClick={() => set('assignees', f.assignees.includes(m.id) ? f.assignees.filter((x) => x !== m.id) : [...f.assignees, m.id])}>{memberLabel(m)}</button>)}</div>
        </fieldset>
        <label className="field">메모<textarea value={f.note} onChange={(e) => set('note', e.target.value)} style={{ minHeight: 70 }} /></label>
        <div className="row">
          <button className="btn small primary" onClick={async () => { if (await ops({ type: 'upsert', coll: 'tasks', item: f })) onClose(); }}>저장</button>
          <button className="btn small" onClick={onClose}>닫기</button>
          <span className="grow" />
          <button className="btn small ghost danger" onClick={async () => { if (confirm('이 할 일을 지울까요?') && await ops({ type: 'delete', coll: 'tasks', id: t.id }, '지웠습니다')) onClose(); }}>삭제</button>
        </div>
      </div>
    </div>
  );
}

function Tasks({ doc, ops }) {
  const [st, setSt] = useState('open');
  const [unit, setUnit] = useState('');
  const today = todayStr();
  const list = doc.tasks.filter((t) => (st === 'all' || (st === 'open' ? t.status !== 'done' : st === 'late' ? t.status !== 'done' && t.due && t.due < today : t.status === st)) && (!unit || t.unit === unit))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const groups = UNITS.map((u) => ({ u, list: list.filter((t) => t.unit === u.id) })).concat([{ u: { id: '', name: '담당 미정' }, list: list.filter((t) => !t.unit) }]).filter((g) => g.list.length);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="row">
        <select className="st-sel" value={st} onChange={(e) => setSt(e.target.value)} aria-label="상태"><option value="open">남은 일</option><option value="late">기한 지남</option>{Object.entries(TASK_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}<option value="all">전체</option></select>
        <select className="st-sel" value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="담당"><option value="">모든 국·공동체</option>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <span className="grow" /><span className="small muted">{list.length}개</span>
      </div>
      <section className="panel"><h3>새 할 일</h3><AddTask doc={doc} base={{}} ops={ops} /></section>
      {groups.map(({ u, list: l }) => (
        <section key={u.id || 'none'} className="panel unit-group"><h3>{u.name} <span className="small muted">{l.length}</span></h3><TaskList doc={doc} tasks={l} ops={ops} showMeeting /></section>
      ))}
      {!groups.length && <p className="muted">해당하는 할 일이 없어요.</p>}
    </div>
  );
}

/* ================= 결정 기록 (Decision Log) */
function Decisions({ doc, ops, goMeeting }) {
  const [q, setQ] = useState('');
  const [f, setF] = useState('all');
  const mt = (id) => doc.meetings.find((m) => m.id === id);
  const list = doc.items.filter((i) => i.outcome !== 'open' && (i.decision || i.kind === 'decision'))
    .filter((i) => f === 'all' || i.outcome === f)
    .filter((i) => !q.trim() || [i.title, i.decision, i.discussion].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (mt(b.meetingId)?.date || '').localeCompare(mt(a.meetingId)?.date || ''));
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p className="notice">내규 3장 3절: 임원단의 가결은 권고적이며, <b>담당 목회자의 최종 승인</b>으로 효력이 생깁니다. 모든 결정은 이 기록(Decision Log)으로 남깁니다.</p>
      <div className="row">
        <input className="mini-input" style={{ maxWidth: 280 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="결정 찾기" aria-label="찾기" />
        <select className="st-sel" value={f} onChange={(e) => setF(e.target.value)} aria-label="결과"><option value="all">모든 결과</option>{Object.entries(OUTCOMES).filter(([k]) => k !== 'open').map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
      </div>
      {list.map((i) => {
        const m = mt(i.meetingId); const t = tally(doc, i);
        return (
          <article key={i.id} className={'agenda-item k-' + i.kind}>
            <div className="meta"><OutcomePill outcome={i.outcome} /><span>{fmtDate(m?.date) || ''} · {m?.title}</span>{i.unit && <span>· {unitName(i.unit)}</span>}<span style={{ flex: 1 }} /><button className="link small" onClick={() => goMeeting(i.meetingId)}>회의 열기</button></div>
            <h4>{i.title}</h4>
            {i.decision && <div className="decision-box">{i.decision}</div>}
            {i.kind === 'decision' && t.voters > 0 && <span className="small muted">찬성 {t.yes} · 반대 {t.no} · 기권 {t.abstain}{t.recuse ? ` · 회피 ${t.recuse}` : ''}</span>}
            {i.outcome === 'passed' && <div className="row"><button className="btn small primary" onClick={() => ops({ type: 'outcome', itemId: i.id, outcome: 'approved' }, '최종 승인했어요')}>목회자 최종 승인</button><button className="btn small" onClick={() => ops({ type: 'outcome', itemId: i.id, outcome: 'held' }, '보류했어요')}>보류</button></div>}
            {i.approvedAt && <span className="small t-green">✔ {new Date(i.approvedAt).toLocaleDateString('ko-KR')} 승인</span>}
          </article>
        );
      })}
      {!list.length && <p className="muted">해당하는 결정이 없어요.</p>}
    </div>
  );
}

/* ================= 안건 제안함 */
function Proposals({ doc, ops }) {
  const upcoming = doc.meetings.filter((m) => m.status !== 'closed');
  const [pick, setPick] = useState({});
  const list = [...doc.proposals].sort((a, b) => (a.status === 'new' ? -1 : 1) - (b.status === 'new' ? -1 : 1) || b.createdAt.localeCompare(a.createdAt));
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <p className="notice">임원들이 앱에서 낸 안건 제출 양식(매뉴얼 4장)입니다. 회의에 넣으면 그 회의의 안건이 되고, 아젠다 메일에 함께 나갑니다.</p>
      {list.map((p) => (
        <article key={p.id} className={'agenda-item k-' + p.kind}>
          <div className="meta"><KindPill kind={p.kind} /><span>{p.byName} · {unitName(p.unit)}</span><span>· {new Date(p.createdAt).toLocaleDateString('ko-KR')}</span>{p.status !== 'new' && <Pill tone={p.status === 'added' ? 'green' : 'muted'}>{p.status === 'added' ? '회의에 넣음' : '보류'}</Pill>}</div>
          <h4>{p.title}</h4>
          <p className="body">{p.narrative}</p>
          {p.objective && <p className="small"><b>목표</b> {p.objective}</p>}
          {p.keyResults && <p className="small"><b>핵심 결과</b> {p.keyResults}</p>}
          {p.support && <p className="small"><b>필요한 지원</b> {p.support}</p>}
          {p.link && <a className="small" href={p.link} target="_blank" rel="noreferrer">자료 ↗</a>}
          {p.status === 'new' && (
            <div className="row">
              <select className="st-sel" value={pick[p.id] || upcoming[0]?.id || ''} onChange={(e) => setPick((x) => ({ ...x, [p.id]: e.target.value }))} aria-label="회의 고르기">
                {upcoming.map((m) => <option key={m.id} value={m.id}>{meetingWhen(m) || '날짜 미정'} {m.title}</option>)}
              </select>
              <button className="btn small primary" disabled={!upcoming.length} onClick={() => ops({ type: 'proposalToMeeting', id: p.id, meetingId: pick[p.id] || upcoming[0]?.id }, '회의 안건에 넣었어요')}>회의에 넣기</button>
              <button className="btn small" onClick={() => ops({ type: 'upsert', coll: 'proposals', item: { ...p, status: 'declined' } }, '보류했어요')}>보류</button>
            </div>
          )}
        </article>
      ))}
      {!list.length && <p className="muted">아직 들어온 제안이 없어요.</p>}
    </div>
  );
}

/* ================= 임원 */
function Members({ doc, ops, mail, say }) {
  const [edit, setEdit] = useState(null);
  const [linkShown, setLinkShown] = useState(null);
  const getLink = async (m, reset) => {
    if (reset && !confirm(`${memberLabel(m)}님의 개인 링크를 새로 만들까요? 예전 링크는 바로 막힙니다.`)) return;
    try { const r = await call('/api/admin/link', { memberId: m.id, reset }); setLinkShown({ m, link: r.link }); } catch (e) { say(e.message); }
  };
  const groups = Object.keys(MEMBER_TYPES).map((k) => ({ k, list: doc.members.filter((m) => m.type === k) }));
  const withEmail = doc.members.filter((m) => m.active && m.email).length;
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <p className="notice">내규 3장 3절 — <b>Core</b>: 담당 목회자(의장), 4국장, 공동체장 (심의·결정) · <b>Partner</b>: 찬양팀장, 행정간사, 디자이너, 전도사 등 (자문·발언) · <b>Advisory</b>: 지원팀 (자문, 의결권 없음). 노션에 이름이 없어서 이름·이메일은 비워 두었어요.</p>
      <div className="row">
        <button className="btn small primary" onClick={() => setEdit({ id: uid(), name: '', title: '', unit: 'all', type: 'core', email: '', active: true, _new: true })}>+ 임원 추가</button>
        <button className="btn small" disabled={!withEmail} onClick={() => { if (confirm(`이메일이 있는 ${withEmail}명에게 개인 링크 메일을 보낼까요?`)) mail('link'); }}>모두에게 개인 링크 메일</button>
      </div>
      {groups.map(({ k, list }) => list.length > 0 && (
        <section key={k} className="panel">
          <h3>{MEMBER_TYPES[k].label} <span className="small muted">— {MEMBER_TYPES[k].desc}</span></h3>
          <div className="tscroll"><table className="tbl" style={{ minWidth: 640 }}>
            <thead><tr><th>이름 · 직분</th><th>국·공동체</th><th>이메일</th><th>개인 링크</th><th /></tr></thead>
            <tbody>{list.map((m) => (
              <tr key={m.id} style={{ opacity: m.active ? 1 : 0.5 }}>
                <td><b>{m.name || <span className="muted">(이름 없음)</span>}</b> <span className="small muted">{m.title}</span>{!m.active && <span className="small t-red"> · 쉬는 중</span>}</td>
                <td className="small">{unitName(m.unit)}</td>
                <td className="small">{m.email || <span className="t-red">없음</span>}</td>
                <td><div className="row" style={{ gap: 6 }}>
                  <button className="link small" onClick={() => getLink(m, false)}>링크 보기</button>
                  {m.email && <button className="link small" onClick={() => mail('link', '', [m.id])}>메일로 보내기</button>}
                  {m.hasLink && <button className="link small" onClick={() => getLink(m, true)}>새로 만들기</button>}
                </div></td>
                <td><button className="btn small" onClick={() => setEdit(m)}>편집</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      ))}
      {edit && <MemberModal m={edit} ops={ops} onClose={() => setEdit(null)} />}
      {linkShown && (
        <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && setLinkShown(null)}>
          <div className="modal" role="dialog" aria-modal="true">
            <h3>{memberLabel(linkShown.m)} 개인 링크</h3>
            <p className="small muted">이 링크를 누르면 비밀번호 없이 임원 화면이 열려요. 본인에게만 보내 주세요.</p>
            <input className="mini-input mono" readOnly value={linkShown.link} onFocus={(e) => e.target.select()} />
            <div className="row"><button className="btn small primary" onClick={async () => { try { await navigator.clipboard.writeText(linkShown.link); say('복사했어요'); } catch { say('글 상자를 눌러 복사해 주세요'); } }}>복사</button><button className="btn small" onClick={() => setLinkShown(null)}>닫기</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

function MemberModal({ m, ops, onClose }) {
  const [f, setF] = useState(m);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="임원 편집">
        <div className="grid2">
          <label className="field">이름<input value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label className="field">직분<input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="예: 예배국장" /></label>
          <label className="field">국·공동체<select value={f.unit} onChange={(e) => set('unit', e.target.value)}>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label className="field">구분<select value={f.type} onChange={(e) => set('type', e.target.value)}>{Object.entries(MEMBER_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label} — {v.desc}</option>)}</select></label>
          <label className="field">이메일<input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></label>
          <label className="field">연락처<input value={f.phone || ''} onChange={(e) => set('phone', e.target.value)} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => set('active', e.target.checked)} />지금 섬기는 중 (끄면 메일·투표·출석에서 빠져요)</label>
        <div className="row">
          <button className="btn small primary" onClick={async () => { const { _new, hasLink, ...item } = f; if (await ops({ type: 'upsert', coll: 'members', item })) onClose(); }}>저장</button>
          <button className="btn small" onClick={onClose}>닫기</button>
          <span className="grow" />
          {!m._new && !m.isPastor && <button className="btn small ghost danger" onClick={async () => { if (confirm('명단에서 지울까요? 보통은 ‘섬기는 중’을 끄는 것을 권해요.') && await ops({ type: 'delete', coll: 'members', id: m.id }, '지웠습니다')) onClose(); }}>삭제</button>}
        </div>
      </div>
    </div>
  );
}

/* ================= 설정 */
function Settings({ doc, ops, flags }) {
  const [f, setF] = useState(doc.settings);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div style={{ display: 'grid', gap: 16, maxWidth: 720 }}>
      <section className="panel">
        <h3>기본</h3>
        <div className="grid2">
          <label className="field">이름<input value={f.orgName} onChange={(e) => set('orgName', e.target.value)} /></label>
          <label className="field">담당 목회자<input value={f.pastorName} onChange={(e) => set('pastorName', e.target.value)} /></label>
          <label className="field">기본 장소<input value={f.defaultPlace} onChange={(e) => set('defaultPlace', e.target.value)} /></label>
          <label className="field">기본 시간<input type="time" value={f.defaultTime} onChange={(e) => set('defaultTime', e.target.value)} /></label>
        </div>
        <label className="field">답장 받을 주소 (선택)<input type="email" value={f.replyTo} onChange={(e) => set('replyTo', e.target.value)} placeholder="임원이 메일에 답장하면 이 주소로" /></label>
        <label className="check"><input type="checkbox" checked={f.autoAgenda} onChange={(e) => set('autoAgenda', e.target.checked)} />회의 전날 아침 아젠다 메일 자동 발송 (‘예정’ 상태 회의만)</label>
        <label className="check"><input type="checkbox" checked={f.dueReminders} onChange={(e) => set('dueReminders', e.target.checked)} />할 일 기한 하루 전 담당자에게 알림 메일</label>
        <div className="row"><button className="btn small primary" onClick={() => ops({ type: 'settings', value: f })}>저장</button></div>
      </section>
      <section className="panel">
        <h3>투표 결과 알리는 방식</h3>
        <p className="small muted" style={{ margin: 0 }}>임원 앱과 결과 메일에 보이는 말이에요. 어느 쪽이든 누가 무엇을 골랐는지와 표 수는 보이지 않아요 (이 관리 화면에서만 보여요).</p>
        <label className="check" style={{ alignItems: 'flex-start' }}><input type="radio" name="vd" checked={f.voteDisplay !== 'level'} onChange={() => set('voteDisplay', 'simple')} />
          <span><b>결과만 (추천)</b> — ‘가결’ · ‘부결’ · ‘보류’<br /><span className="small muted">반대가 있었는지도 드러나지 않아서, 소수 의견을 낸 사람을 짐작하는 일이 없어요.</span></span></label>
        <label className="check" style={{ alignItems: 'flex-start' }}><input type="radio" name="vd" checked={f.voteDisplay === 'level'} onChange={() => set('voteDisplay', 'level')} />
          <span><b>찬성 정도까지</b> — ‘전원 찬성으로 가결’ · ‘과반 찬성으로 가결’ · ‘부결’ · ‘보류’<br /><span className="small muted">만장일치를 함께 기뻐할 수 있지만, ‘과반’이 나오면 누가 반대했는지 짐작할 수 있어요. 부결은 정도를 표시하지 않아요.</span></span></label>
        <div className="row"><button className="btn small primary" disabled={(f.voteDisplay || 'simple') === (doc.settings.voteDisplay || 'simple')} onClick={() => ops({ type: 'settings', value: f }, '저장했어요')}>저장</button></div>
      </section>
      <section className="panel">
        <h3>연결 상태</h3>
        <p className="small">메일 (Gmail): {flags.mail ? <b className="t-green">연결됨</b> : <b className="t-red">없음 — GMAIL_USER, GMAIL_APP_PASSWORD</b>}</p>
        <p className="small">자동 발송 (Vercel Cron): {flags.cron ? <b className="t-green">켜짐</b> : <b className="t-red">없음 — CRON_SECRET</b>}</p>
        <p className="small">AI (회의록 정리 · 논의 체크리스트 · 후속 작업): {flags.ai ? <b className="t-green">켜짐</b> : <b className="t-muted">없음 — ANTHROPIC_API_KEY (선택)</b>}</p>
      </section>
      <section className="panel">
        <h3>최근 보낸 메일</h3>
        <div className="list">{[...doc.mailLog].reverse().slice(0, 15).map((l, k) => (
          <div key={k} className="small">{new Date(l.at).toLocaleString('ko-KR')} · {{ agenda: '아젠다', result: '회의 결과', link: '개인 링크', vote: '투표 요청', voteResult: '투표 결과', reminder: '기한 알림' }[l.kind] || l.kind} · {l.sent}명{l.failed ? ` · 실패 ${l.failed}` : ''}{l.auto ? ' · 자동' : ''}</div>
        ))}{!doc.mailLog.length && <p className="small muted">아직 없어요.</p>}</div>
      </section>
    </div>
  );
}

/* ================= 회의록 붙여 넣어 정리 (Claude) */
function ImportModal({ doc, meeting, ops, say, onClose }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [pickI, setPickI] = useState({});
  const [pickT, setPickT] = useState({});
  async function read() {
    setBusy(true);
    try { const r = await call('/api/admin/import', { text }); setRes(r); setPickI(Object.fromEntries(r.items.map((_, k) => [k, true]))); setPickT(Object.fromEntries(r.tasks.map((_, k) => [k, true]))); }
    catch (e) { say(e.message); } finally { setBusy(false); }
  }
  async function add() {
    const base = itemsOf(doc, meeting.id).length;
    const idByTitle = {};
    const list = [];
    res.items.forEach((i, k) => { if (!pickI[k]) return; const id = uid(); idByTitle[i.title] = id; list.push({ type: 'upsert', coll: 'items', item: { id, meetingId: meeting.id, order: base + k, title: i.title, kind: i.kind, unit: i.unit === 'all' ? '' : i.unit, outcome: i.outcome, decision: i.decision, discussion: i.discussion } }); });
    res.tasks.forEach((t, k) => { if (!pickT[k]) return; list.push({ type: 'upsert', coll: 'tasks', item: { id: uid(), meetingId: meeting.id, itemId: idByTitle[t.itemTitle] || '', title: t.title, unit: t.unit, helpers: t.helpers, due: t.due } }); });
    if (res.openQuestions) list.push({ type: 'upsert', coll: 'meetings', item: { ...meeting, notes: [meeting.notes, res.openQuestions].filter(Boolean).join('\n\n') } });
    if (await ops(list, '회의에 넣었어요')) onClose();
  }
  return (
    <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="회의록 정리" style={{ maxWidth: 780 }}>
        <h3>회의록 붙여 넣어 정리</h3>
        {!res ? <>
          <p className="small muted">노션·구글 문서의 회의록을 통째로 붙여 넣으면, 안건별 결과(결정·보류·논의)와 국별 할 일을 뽑아 줍니다. 적혀 있지 않은 담당·기한은 지어내지 않고 비워 둬요.</p>
          <textarea className="mini-input" style={{ minHeight: 260 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="회의록 붙여 넣기" />
          <div className="row"><button className="btn small primary" disabled={busy || text.trim().length < 30} onClick={read}>{busy ? '읽는 중… (30초쯤)' : '정리하기'}</button><button className="btn small" onClick={onClose}>닫기</button></div>
        </> : <>
          <b>안건 {res.items.length}개</b>
          {res.items.map((i, k) => (
            <label key={k} className="check" style={{ alignItems: 'flex-start' }}><input type="checkbox" checked={!!pickI[k]} onChange={(e) => setPickI((x) => ({ ...x, [k]: e.target.checked }))} />
              <span><KindPill kind={i.kind} /> <OutcomePill outcome={i.outcome} /> <b>{i.title}</b> <span className="small muted">{unitName(i.unit)}</span>{i.decision && <><br /><span className="small">{i.decision}</span></>}</span></label>
          ))}
          <b>할 일 {res.tasks.length}개</b>
          {res.tasks.map((t, k) => (
            <label key={k} className="check"><input type="checkbox" checked={!!pickT[k]} onChange={(e) => setPickT((x) => ({ ...x, [k]: e.target.checked }))} /><span>{t.title} <span className="small muted">— {unitName(t.unit)}{t.due ? ` · ${fmtDate(t.due)}` : ''}</span></span></label>
          ))}
          {res.openQuestions && <p className="small"><b>미결</b> {res.openQuestions}</p>}
          <div className="row"><button className="btn small primary" onClick={add}>골라서 이 회의에 넣기</button><button className="btn small" onClick={() => setRes(null)}>다시</button></div>
        </>}
      </div>
    </div>
  );
}

/* ================= 지난 회의 미결 안건 이월 */
function CarryBanner({ doc, m, ops }) {
  const list = unresolvedFor(doc, m.id);
  const [off, setOff] = useState({});
  if (!list.length) return null;
  const pick = list.filter((i) => !off[i.id]);
  return (
    <section className="panel" style={{ borderColor: 'var(--yellow)', borderWidth: 2 }}>
      <h3>지난 회의에서 결정되지 않은 안건 {list.length}개</h3>
      <p className="small muted">보류됐거나 결정·투표가 끝나지 않은 안건이에요. 이 회의 안건으로 올리면 지난 논의와 투표 결과가 함께 붙고, 투표는 새로 받습니다. 아젠다 메일을 보낼 때도 자동으로 올라가요.</p>
      <div className="list">
        {list.map((i) => {
          const from = doc.meetings.find((x) => x.id === i.meetingId);
          return (
            <div key={i.id} className="row" style={{ alignItems: 'flex-start' }}>
              <label className="check grow"><input type="checkbox" checked={!off[i.id]} onChange={(e) => setOff((x) => ({ ...x, [i.id]: !e.target.checked }))} />
                <span><KindPill kind={i.kind} /> <OutcomePill outcome={i.outcome} /> <b>{i.title}</b><br /><span className="small muted">{fmtDate(from?.date) || ''} {from?.title}{i.carryCount ? ` · 이미 ${i.carryCount}번 넘어옴` : ''}</span></span>
              </label>
              <button className="link small" onClick={() => { if (confirm('이 안건을 더 이상 다음 회의로 넘기지 않을까요? (기록은 그대로 남아요)')) ops({ type: 'dropCarry', itemId: i.id }, '다음부터 올리지 않아요'); }}>더는 올리지 않기</button>
            </div>
          );
        })}
      </div>
      <div className="row"><button className="btn small primary" disabled={!pick.length} onClick={() => ops({ type: 'carryOver', meetingId: m.id, itemIds: pick.map((i) => i.id) }, `${pick.length}개 안건을 이 회의에 올렸어요`)}>{pick.length}개를 이 회의 안건으로 올리기</button></div>
    </section>
  );
}
