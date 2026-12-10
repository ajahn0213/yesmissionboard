'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { UNITS, ITEM_KINDS, TASK_STATUS, VOTES, MEMBER_TYPES, MEMBER_OUTCOMES, unitName, meetingWhen, isMine, fmtDate, MEETING_STATUS, ownerOf, memberLabel } from '@/lib/model';
import { Pill, KindPill, dueLabel, Toast, todayStr } from './ui';
const OutcomePill = ({ outcome, text }) => (outcome && outcome !== 'open' ? <Pill tone={MEMBER_OUTCOMES[outcome].tone}>{text || MEMBER_OUTCOMES[outcome].label}</Pill> : null);

const H = { 'content-type': 'application/json', 'x-yes-board': '1' };

export default function Me() {
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('meeting');
  const [toast, setToast] = useState('');
  const say = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2400); }, []);

  useEffect(() => {
    if (location.hash === '#tasks') setTab('tasks');
    (async () => {
      const r = await fetch('/api/me'); const j = await r.json().catch(() => ({}));
      if (r.ok) setV(j); else setErr(new URLSearchParams(location.search).get('link') === 'bad' ? '링크가 맞지 않거나 새 링크로 바뀌었어요. 담당 목회자께 새 링크를 요청해 주세요.' : '임원단 메일에 있는 개인 링크로 들어와 주세요.');
    })();
  }, []);

  const act = useCallback(async (body, msg = '저장했어요') => {
    const opts = { method: 'POST', headers: H, body: JSON.stringify(body) };
    let r;
    try { r = await fetch('/api/me', opts); }
    catch { await new Promise((ok) => setTimeout(ok, 900)); try { r = await fetch('/api/me', opts); } catch { say('서버에 연결하지 못했어요. 새로고침한 뒤 다시 해 주세요.'); return false; } }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { say(j.error || '저장하지 못했어요'); return false; }
    setV(j); if (msg) say(msg); return true;
  }, [say]);

  if (err) return (
    <div className="login">
      <img src="/brand/yes-mark-ink.png" alt="YES" style={{ height: 28, width: 'auto' }} />
      <h1 style={{ fontSize: 24, fontWeight: 800 }}>YES Mission Board</h1>
      <p className="notice warn">{err}</p>
      <a className="small muted" href="/admin">담당 목회자 관리 화면 →</a>
    </div>
  );
  if (!v) return <div className="me-wrap" style={{ paddingTop: 40 }}><p className="muted">불러오는 중…</p></div>;

  const me = v.me;
  const myTasks = v.tasks.filter((t) => isMine(t, me) && t.status !== 'done');
  const toVote = me.type === 'core' ? (v.openVotes || []).filter((i) => !i.myVote) : [];
  const T = (id, label, badge) => <button role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}{badge ? <span className="badge">{badge}</span> : null}</button>;

  return (
    <>
      <div className="stripe" aria-hidden="true"><i /><i /><i /><i /></div>
      <header className="me-head">
        <div className="row"><img src="/brand/yes-mark-ink.png" alt="YES" style={{ height: 22, width: 'auto' }} /><span className="small muted" style={{ fontWeight: 700 }}>{v.settings.orgName}</span></div>
        <h1 style={{ fontSize: 26, fontWeight: 800, marginTop: 10 }}>{me.name || me.title}{me.name && me.title ? <span className="muted" style={{ fontSize: 16, fontWeight: 600 }}> {me.title}</span> : null}</h1>
        <p className="small muted">{unitName(me.unit)} · {MEMBER_TYPES[me.type].label} — {MEMBER_TYPES[me.type].desc}</p>
      </header>
      <nav className="navbar" role="tablist"><div className="in">
        {T('meeting', '이번 회의', toVote.length)}{T('tasks', '내 할 일', myTasks.length)}{T('decisions', '결정 기록')}{T('history', '지난 회의')}{T('propose', '안건 제안')}
      </div></nav>
      <main className="me-wrap" style={{ paddingTop: 18 }}>
        {tab === 'meeting' && <ThisMeeting v={v} act={act} />}
        {tab === 'tasks' && <MyTasks v={v} act={act} />}
        {tab === 'decisions' && <DecisionLog v={v} />}
        {tab === 'history' && <History v={v} act={act} />}
        {tab === 'propose' && <Propose v={v} act={act} />}
      </main>
      <Toast msg={toast} />
    </>
  );
}

function pickMeeting(v) {
  const live = v.meetings.find((m) => m.status === 'live');
  if (live) return live;
  const today = todayStr();
  const up = v.meetings.filter((m) => m.status === 'planned').sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  return up.find((m) => !m.date || m.date >= today) || up[0] || [...v.meetings].sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
}

function ThisMeeting({ v, act }) {
  const m = pickMeeting(v);
  // 회의 때 결정 못 해 메일로 받는 투표 — 지금 보이는 회의 밖의 것만 위에 따로
  const elsewhere = v.me.type === 'core' ? (v.openVotes || []).filter((i) => !m || i.meetingId !== m.id) : [];
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {elsewhere.length > 0 && (
        <section className="panel" style={{ borderColor: 'var(--red)' }}>
          <h3>🗳 투표해 주세요 <span className="muted" style={{ fontWeight: 600, fontSize: 14 }}>· {elsewhere.filter((i) => !i.myVote).length}건 남음</span></h3>
          <p className="small muted" style={{ margin: 0 }}>회의 때 결정하지 못하고 투표로 정하기로 한 안건이에요.</p>
          {elsewhere.map((i) => <ItemView key={i.id} v={v} i={i} n="🗳" act={act} label={i.meetingLabel} />)}
        </section>
      )}
      {m ? <MeetingView v={v} m={m} act={act} /> : <p className="muted">아직 공개된 회의가 없어요.</p>}
    </div>
  );
}

/* 함께 쓰는 회의 기록: 내 칸 + 다른 임원 기록 */
function NoteBox({ v, m, itemId, act, title }) {
  const notes = (v.notes || []).filter((n) => n.meetingId === m.id && n.itemId === (itemId || ''));
  const mine = notes.find((n) => n.by === v.me.id);
  const others = notes.filter((n) => n.by !== v.me.id);
  const [text, setText] = useState(mine?.text || '');
  const [show, setShow] = useState(false);
  useEffect(() => setText(mine?.text || ''), [mine?.text]);
  const locked = !!m.minutes?.publishedAt || m.status === 'draft';
  const live = m.status === 'live';
  if (locked && !notes.length) return null;
  return (
    <div className="notes">
      <div className="row"><b className="small grow">📝 {title || '회의 기록'}</b>{others.length > 0 && <button className="link small" onClick={() => setShow((x) => !x)}>{show ? '다른 기록 접기' : `다른 임원 기록 ${others.length}`}</button>}</div>
      {(show || locked) && others.map((n) => <div key={n.id} className="note"><span className="small muted">{n.name}</span><div style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div></div>)}
      {!locked ? <>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={live ? '오가는 이야기·결정·숫자를 적어 주세요. 모두의 기록을 모아 회의록이 만들어져요.' : '이 안건에 대한 기록'} style={{ minHeight: live ? 80 : 56, fontSize: 14 }} />
        {text !== (mine?.text || '') && <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => act({ action: 'note', meetingId: m.id, itemId: itemId || '', text }, '기록했어요')}>기록 저장</button>}
      </> : mine && <div className="note" style={{ borderLeftColor: 'var(--ink)' }}><span className="small muted">내 기록</span><div style={{ whiteSpace: 'pre-wrap' }}>{mine.text}</div></div>}
    </div>
  );
}

function MeetingView({ v, m, act }) {
  const items = v.items.filter((i) => i.meetingId === m.id).sort((a, b) => a.order - b.order);
  const total = items.reduce((s, i) => s + (i.minutes || 0), 0);
  const tasks = v.tasks.filter((t) => t.meetingId === m.id);
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="panel ink">
        <span className="eyebrow">{MEETING_STATUS[m.status]}</span>
        <h2 style={{ fontSize: 22, fontWeight: 800 }}>{m.title}</h2>
        <p className="muted">{meetingWhen(m) || '날짜 미정'}{m.place ? ` · ${m.place}` : ''} · 안건 {items.length}개{total ? ` · ${total}분` : ''}</p>
        {m.purpose && <p className="small" style={{ whiteSpace: 'pre-wrap' }}><b>회의 목표</b> {m.purpose}</p>}
        {m.devotion && <p className="small"><b>묵상·기도</b> {m.devotion}</p>}
        {m.status === 'planned' && <p className="small muted">매뉴얼대로 모든 안건은 미리 읽은 문서를 바탕으로 진행해요. 회의 전에 읽고 기도로 준비해 주세요.</p>}
      </section>
      {m.minutes?.publishedAt && (
        <details className="panel fold" open>
          <summary><b>📄 회의록</b> <span className="small muted">공개 {new Date(m.minutes.publishedAt).toLocaleDateString('ko-KR')}</span></summary>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.7 }}>{m.minutes.text}</div>
        </details>
      )}
      {['live', 'done'].includes(m.status) && !m.minutes?.publishedAt && <p className="notice" style={{ margin: 0 }}>📝 모든 임원이 서기예요. 안건마다 아래 ‘회의 기록’ 칸에 적어 주세요. 다 적었으면 맨 아래 <b>다 적었어요</b>를 눌러 주세요.</p>}
      {items.map((i, k) => <div key={i.id} style={{ display: 'grid', gap: 0 }}>
        <ItemView v={v} i={i} n={k + 1} act={act} />
        {m.status !== 'planned' && i.kind !== 'report' && <NoteBox v={v} m={m} itemId={i.id} act={act} />}
      </div>)}
      {m.status !== 'planned' && <NoteBox v={v} m={m} itemId="" act={act} title="회의 전체 · 기타 기록" />}
      {['live', 'done', 'closed'].includes(m.status) && !m.minutes?.publishedAt && (
        <section className="panel" style={{ background: 'var(--tint)', borderColor: 'transparent' }}>
          {(m.notesDone || []).includes(v.me.id)
            ? <div className="row"><span className="grow">✔ 기록 완료로 표시했어요. 모두 완료하면 회의록이 만들어져요.</span><button className="link small" onClick={() => act({ action: 'notesDone', meetingId: m.id, done: false }, '다시 적을 수 있어요')}>취소</button></div>
            : <div className="row"><span className="grow small">이 회의 기록을 다 적었나요?</span><button className="btn small primary" onClick={() => act({ action: 'notesDone', meetingId: m.id, done: true }, '고마워요! 기록 완료로 표시했어요')}>다 적었어요</button></div>}
        </section>
      )}
      {tasks.length > 0 && (
        <section className="panel">
          <h3>이 회의의 실행 과제</h3>
          <div className="list">{tasks.map((t) => <TaskRow key={t.id} v={v} t={t} act={act} />)}</div>
        </section>
      )}
      {m.notes && <section className="panel"><h3>미결 · 다음 점검</h3><p className="small" style={{ whiteSpace: 'pre-wrap' }}>{m.notes}</p></section>}
      {m.nextNote && <p className="small"><b>다음 회의</b> {m.nextNote}</p>}
    </div>
  );
}

function ItemView({ v, i, n, act, label }) {
  const me = v.me;
  const [text, setText] = useState('');
  const [writing, setWriting] = useState(false);
  const [reason, setReason] = useState('');
  const comments = v.comments.filter((c) => c.itemId === i.id);
  const canVote = me.type === 'core' && i.voteOpen && i.outcome === 'open';
  const owner = ownerOf(v, i).member;
  const iOwn = owner?.id === me.id;
  const canCheck = iOwn || me.isPastor;
  const follow = v.tasks.filter((t) => t.itemId === i.id);
  async function vote(val) {
    if (val === 'recuse' && !reason.trim()) { setReason(' '); return; }
    await act({ action: 'vote', itemId: i.id, v: i.myVote === val ? '' : val, reason: reason.trim() }, i.myVote === val ? '투표를 취소했어요' : `${VOTES[val]}(으)로 투표했어요`);
  }
  return (
    <article className={'agenda-item k-' + i.kind}>
      <div className="meta"><b>{n}</b><KindPill kind={i.kind} />{i.unit && <span>{unitName(i.unit)}</span>}{i.presenter && <span>· {i.presenter}</span>}{i.minutes ? <span>· {i.minutes}분</span> : null}<OutcomePill outcome={i.outcome} text={i.resultText} />{i.carryCount > 0 && <Pill tone="yellow">↻ 지난 회의에서 넘어옴</Pill>}{iOwn && <Pill tone="blue">내가 책임자</Pill>}</div>
      {label && <span className="small muted">{label}</span>}
      <h4>{i.title}</h4>
      {i.narrative && <p className="body">{i.narrative}</p>}
      {i.proposal && <details className="proposal"><summary>📎 제안서 전문 보기{i.proposalName ? ` — ${i.proposalName}` : ''}</summary><div className="proposal-body">{i.proposal}</div></details>}
      {i.history && <p className="small" style={{ whiteSpace: 'pre-wrap', background: 'var(--tint)', padding: '8px 10px' }}><b>지난 논의</b>{'\n'}{i.history}</p>}
      {(i.objective || i.keyResults) && <p className="small"><b>목표</b> {i.objective}{i.keyResults && <><br /><b>핵심 결과</b> {i.keyResults}</>}</p>}
      {i.support && <p className="small"><b>필요한 지원</b> {i.support}</p>}
      {i.link && <a className="small" href={i.link} target="_blank" rel="noreferrer">참고 자료 ↗</a>}
      {i.kind !== 'report' && owner && <p className="small" style={{ margin: 0 }}><b>책임자</b> {memberLabel(owner)}</p>}
      {i.kind !== 'report' && i.checklist.length > 0 && (
        <div className="checklist">
          <b>이 안건에서 정할 것 <span className="muted" style={{ fontWeight: 400 }}>· {i.checklist.filter((c) => c.done).length}/{i.checklist.length}{canCheck ? ' · 정해지면 체크해 주세요' : ''}</span></b>
          {i.checklist.map((c) => (
            <label key={c.id} className="check" style={{ fontSize: 14, cursor: canCheck ? 'pointer' : 'default' }}>
              <input type="checkbox" checked={c.done} disabled={!canCheck} onChange={(e) => act({ action: 'check', itemId: i.id, checkId: c.id, done: e.target.checked }, '')} />
              <span><span style={c.done ? { textDecoration: 'line-through', color: 'var(--muted)' } : null}>{c.text}</span>{c.why && <span className="small muted" style={{ display: 'block', fontWeight: 400 }}>{c.why}</span>}</span>
            </label>
          ))}
          {iOwn && i.prepNote && i.outcome === 'open' && <p className="small" style={{ margin: 0, padding: '8px 10px', background: '#fff5d9' }}><b>회의 전에 준비해 오세요</b> {i.prepNote}</p>}
        </div>
      )}
      {i.discussion && i.outcome !== 'open' && <p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{i.discussion}</p>}
      {i.decision && i.outcome !== 'open' && <div className="decision-box">{i.decision}</div>}

      {i.kind === 'decision' && i.voteOpen && i.outcome === 'open' && <span className="small muted">투표 진행 중 · 결과(승인·보류·반대)는 결정된 뒤 알려 드려요.</span>}
      {canVote && (
        <div style={{ display: 'grid', gap: 8 }}>
          <span className="small"><b>내 투표</b> {i.myVote ? <span className="t-green">— {VOTES[i.myVote]}</span> : <span className="t-red">— 아직 안 함</span>}</span>
          <div className="vote-btns" role="group" aria-label="투표">
            {Object.entries(VOTES).map(([k, label]) => <button key={k} className={'v-' + k} aria-pressed={i.myVote === k} onClick={() => vote(k)}>{label.replace(' (이해충돌)', '')}</button>)}
          </div>
          {reason !== '' && !i.myVote && (
            <div className="row"><input className="mini-input" style={{ flex: 1 }} value={reason.trimStart()} onChange={(e) => setReason(e.target.value || ' ')} placeholder="회피 사유 (회의록에 남아요 · 내규 10장 1절)" /><button className="btn small" onClick={() => reason.trim() && vote('recuse')}>회피로 투표</button></div>
          )}
          <span className="small muted">출석 과반 찬성으로 가결되고, 담당 목회자의 최종 승인으로 확정돼요. 본인·가족·연인 등과 이해관계가 있으면 ‘회피’를 골라 주세요.</span>
        </div>
      )}
      {i.kind === 'decision' && me.type !== 'core' && i.voteOpen && <span className="small muted">{MEMBER_TYPES[me.type].label} 임원은 투표 대신 아래에 의견을 남겨 주세요.</span>}

      {follow.length > 0 && i.outcome !== 'open' && (
        <div style={{ display: 'grid', gap: 6 }}>
          <b className="small">{iOwn ? '이제 내가 할 일' : '이후 할 일'}</b>
          <div className="list">{follow.map((t) => <TaskRow key={t.id} v={v} t={t} act={act} />)}</div>
        </div>
      )}
      {comments.map((c) => <div key={c.id} className="comment"><b>{c.name}</b> <span className="small muted">{new Date(c.at).toLocaleDateString('ko-KR')}</span><br />{c.text}</div>)}
      {!writing ? <button className="link small" style={{ justifySelf: 'start' }} onClick={() => setWriting(true)}>의견·자료 남기기</button> : (
        <div className="row" style={{ gap: 6 }}>
          <input className="mini-input" style={{ flex: 1 }} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="의견·자료 링크 (임원 모두에게 보여요)" aria-label="의견" />
          <button className="btn small" disabled={!text.trim()} onClick={async () => { if (await act({ action: 'comment', itemId: i.id, text }, '의견을 남겼어요')) { setText(''); setWriting(false); } }}>남기기</button>
        </div>
      )}
    </article>
  );
}

function TaskRow({ v, t, act }) {
  const mine = isMine(t, v.me) || v.me.isPastor;
  const [note, setNote] = useState(t.note);
  const [open, setOpen] = useState(false);
  useEffect(() => setNote(t.note), [t.note]);
  return (
    <div className={'task' + (t.status === 'done' ? ' done' : '')}>
      {mine ? <button className="chk" aria-label={t.status === 'done' ? '완료 취소' : '완료로 표시'} onClick={() => act({ action: 'task', taskId: t.id, status: t.status === 'done' ? 'doing' : 'done' }, t.status === 'done' ? '다시 진행 중으로' : '완료! 수고하셨어요')}>{t.status === 'done' ? '✓' : ''}</button> : <span style={{ width: 26 }} />}
      <div style={{ display: 'grid', gap: 2 }}>
        <span className="title">{t.ai && <span className="ai-tag" title="AI가 결정 내용을 보고 제안한 할 일">✨ AI</span>}{t.title}</span>
        {t.why && <span className="small muted">{t.why}</span>}
        <span className="small muted">{unitName(t.unit) || '담당 미정'}{t.helpers ? ` · 협력 ${t.helpers}` : ''}</span>
        {t.note && !open && <span className="small">💬 {t.note}{t.updatedBy ? <span className="muted"> — {t.updatedBy}</span> : null}</span>}
        {mine && open && (
          <div className="row" style={{ gap: 6 }}>
            <input className="mini-input" style={{ flex: 1 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="진행 상황·도움이 필요한 점" />
            <button className="btn small" onClick={async () => { if (await act({ action: 'task', taskId: t.id, note })) setOpen(false); }}>저장</button>
          </div>
        )}
      </div>
      <div style={{ display: 'grid', gap: 4, justifyItems: 'end' }}>
        {mine ? (
          <select className="st-sel" value={t.status} onChange={(e) => act({ action: 'task', taskId: t.id, status: e.target.value })} aria-label="상태">
            {Object.entries(TASK_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        ) : <Pill tone={TASK_STATUS[t.status].tone}>{TASK_STATUS[t.status].label}</Pill>}
        {dueLabel(t.due, t.status)}
        {mine && <button className="link small" onClick={() => setOpen((x) => !x)}>{open ? '닫기' : '메모'}</button>}
      </div>
    </div>
  );
}

function MyTasks({ v, act }) {
  const [all, setAll] = useState(false);
  const mine = v.tasks.filter((t) => isMine(t, v.me));
  const open = mine.filter((t) => t.status !== 'done').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const done = mine.filter((t) => t.status === 'done');
  const others = v.tasks.filter((t) => !isMine(t, v.me) && t.status !== 'done');
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="panel ink">
        <h3>내가 맡은 일 · {open.length}</h3>
        <p className="small muted">{unitName(v.me.unit)}에 맡겨진 일과 이름으로 맡은 일이에요. 끝나면 체크, 막히면 ‘도움 필요’로 바꿔 주세요. 담당 목회자에게 바로 보여요.</p>
        <div className="list">{open.map((t) => <TaskRow key={t.id} v={v} t={t} act={act} />)}{!open.length && <p className="small muted">남은 일이 없어요 🙌</p>}</div>
      </section>
      {done.length > 0 && <details className="panel"><summary style={{ cursor: 'pointer', fontWeight: 700 }}>끝낸 일 {done.length}</summary><div className="list">{done.map((t) => <TaskRow key={t.id} v={v} t={t} act={act} />)}</div></details>}
      <section className="panel">
        <div className="row"><h3 className="grow">임원단 전체 실행 현황</h3><button className="link small" onClick={() => setAll((x) => !x)}>{all ? '접기' : '펼치기'}</button></div>
        {all ? UNITS.map((u) => { const l = others.filter((t) => t.unit === u.id); return l.length ? <div key={u.id} className="unit-group"><h3>{u.name}</h3><div className="list">{l.map((t) => <TaskRow key={t.id} v={v} t={t} act={act} />)}</div></div> : null; })
          : <p className="small muted">다른 국·공동체의 남은 일 {others.length}개</p>}
      </section>
    </div>
  );
}

function DecisionLog({ v }) {
  const [q, setQ] = useState('');
  const mt = (id) => v.meetings.find((m) => m.id === id);
  const list = v.items.filter((i) => i.outcome !== 'open' && (i.decision || i.kind === 'decision'))
    .filter((i) => !q.trim() || [i.title, i.decision].join(' ').includes(q.trim()))
    .sort((a, b) => (mt(b.meetingId)?.date || '').localeCompare(mt(a.meetingId)?.date || ''));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <p className="notice">모든 결정은 문서로 남겨 공동체와 나눕니다 (매뉴얼 5장). ‘가결 · 목회자 승인 대기’는 담당 목회자의 최종 승인 전이에요.</p>
      <input className="mini-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="결정 찾기" aria-label="찾기" />
      {list.map((i) => (
        <article key={i.id} className={'agenda-item k-' + i.kind}>
          <div className="meta"><OutcomePill outcome={i.outcome} text={i.resultText} /><span>{fmtDate(mt(i.meetingId)?.date)} · {mt(i.meetingId)?.title}</span></div>
          <h4>{i.title}</h4>
          {i.decision && <div className="decision-box">{i.decision}</div>}
        </article>
      ))}
      {!list.length && <p className="muted">아직 기록된 결정이 없어요.</p>}
    </div>
  );
}

function History({ v, act }) {
  const [open, setOpen] = useState('');
  const list = [...v.meetings].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const m = v.meetings.find((x) => x.id === open);
  if (m) return <div style={{ display: 'grid', gap: 12 }}><button className="link" style={{ justifySelf: 'start' }} onClick={() => setOpen('')}>← 회의 목록</button><MeetingView v={v} m={m} act={act} /></div>;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {list.map((x) => (
        <button key={x.id} className="meeting-card" onClick={() => setOpen(x.id)}>
          <span className="small muted">{meetingWhen(x) || '날짜 미정'} · {MEETING_STATUS[x.status]}</span>
          <b>{x.title}</b>
          <span className="small muted">안건 {v.items.filter((i) => i.meetingId === x.id).length} · 할 일 {v.tasks.filter((t) => t.meetingId === x.id).length}{x.minutes?.publishedAt ? ' · 📄 회의록' : ''}</span>
        </button>
      ))}
    </div>
  );
}

function Propose({ v, act }) {
  const blank = { title: '', unit: v.me.unit, kind: 'discussion', narrative: '', objective: '', keyResults: '', support: '', link: '' };
  const [f, setF] = useState(blank);
  const set = (k, x) => setF((p) => ({ ...p, [k]: x }));
  const words = f.narrative.trim() ? f.narrative.trim().split(/\s+/).length : 0;
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="panel ink">
        <h3>YMB 안건 제출 양식</h3>
        <p className="small muted">매뉴얼 4장 양식이에요. 모든 안건은 미리 쓴 문서로만 다뤄요 (구두 보고 최소화). 담당 목회자가 확인한 뒤 회의 안건에 넣어요.</p>
        <label className="field">안건명<input value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={160} /></label>
        <div className="grid2">
          <label className="field">사역 부서<select value={f.unit} onChange={(e) => set('unit', e.target.value)}>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label className="field">결정 유형<select value={f.kind} onChange={(e) => set('kind', e.target.value)}>{['decision', 'discussion', 'feedback'].map((k) => <option key={k} value={k}>{ITEM_KINDS[k].label}</option>)}</select></label>
        </div>
        <label className="field">현황과 문제점 (Narrative, 150~300단어)
          <textarea value={f.narrative} onChange={(e) => set('narrative', e.target.value)} style={{ minHeight: 160 }} placeholder="지금 상황과 문제를 이야기처럼 써 주세요. 누가, 무엇 때문에, 어떤 어려움을 겪고 있는지." />
          <span className="help">{words}단어</span>
        </label>
        <label className="field">목표 (Objective)<input value={f.objective} onChange={(e) => set('objective', e.target.value)} placeholder="예: 청년들의 주중 영적 교제 활성화" /></label>
        <label className="field">핵심 결과 (Key Results)<textarea value={f.keyResults} onChange={(e) => set('keyResults', e.target.value)} style={{ minHeight: 80 }} placeholder={'1. 주중 소그룹 참여 50% 증가\n2. 만족도 4점 이상'} /></label>
        <label className="field">필요한 지원 및 요청사항<textarea value={f.support} onChange={(e) => set('support', e.target.value)} style={{ minHeight: 70 }} /></label>
        <label className="field">참고 자료 링크<input value={f.link} onChange={(e) => set('link', e.target.value)} placeholder="https://…" /></label>
        <button className="btn primary" disabled={!f.title.trim() || f.narrative.trim().length < 10} onClick={async () => { if (await act({ action: 'propose', proposal: f }, '안건을 제출했어요. 감사합니다!')) setF(blank); }}>안건 제출</button>
      </section>
      {v.proposals.length > 0 && (
        <section className="panel"><h3>내가 낸 안건</h3><div className="list">{v.proposals.map((p) => <div key={p.id} className="row"><b className="grow">{p.title}</b><Pill tone={p.status === 'added' ? 'green' : p.status === 'declined' ? 'muted' : 'blue'}>{p.status === 'added' ? '회의에 들어감' : p.status === 'declined' ? '보류' : '검토 중'}</Pill></div>)}</div></section>
      )}
    </div>
  );
}
