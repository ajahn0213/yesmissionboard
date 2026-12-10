// 메일 보내기 묶음 — 개인 링크 만들기 + 사람마다 보내기 + 기록 (서버 전용)
import { updateDoc, getDoc } from './store';
import { randomToken, sha, encrypt, decrypt } from './secure';
import { agendaMail, resultMail, linkMail, reminderMail, voteMail, voteResultMail, sendMail, mailReady } from './mail';
import { isMine, pendingVotes, unmailedResults } from './model';
import { applyAdminOp, autoCarry } from './ops';
import { runForMeeting } from './aiRun';

const okEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || '');
export const memberToken = (m) => (m.linkEnc ? decrypt(m.linkEnc) : null);

// 링크가 없는 사람에게 개인 링크를 만들어 둠
export async function ensureLinks(ids, reset = false) {
  return updateDoc((d) => {
    for (const m of d.members) {
      if (!ids.includes(m.id)) continue;
      if (m.linkHash && !reset) continue;
      const t = randomToken(18);
      m.linkHash = sha('in:' + t); m.linkEnc = encrypt(t);
      if (reset) m.tokenVer = (m.tokenVer || 1) + 1;
    }
    return d;
  });
}
export const linkOf = (m, appUrl) => `${appUrl}/in/${memberToken(m)}`;

// kind: agenda | result | link
export async function deliver({ kind, meetingId, memberIds, itemIds, appUrl, auto = false }) {
  if (!mailReady()) throw new Error('메일 설정(GMAIL_USER·GMAIL_APP_PASSWORD)이 없어 보낼 수 없습니다.');
  if (kind === 'vote') return deliverVotes({ itemIds, appUrl, auto });
  if (kind === 'voteResult') return deliverVoteResults({ itemIds, appUrl, auto });
  let d = await getDoc();
  // 아젠다를 보낼 때, 지난 회의에서 결정되지 않은 안건을 이 회의로 먼저 올림
  if (kind === 'agenda' && meetingId && d.meetings.some((m) => m.id === meetingId)) {
    d = await updateDoc((x) => { applyAdminOp(x, { type: 'carryOver', meetingId }); return x; });
  }
  // AI: 아젠다 전에는 논의 체크리스트, 결과 메일 전에는 책임자 후속 작업 (실패해도 메일은 보냄)
  if (meetingId && (kind === 'agenda' || kind === 'result')) {
    try { if (await runForMeeting(meetingId, kind === 'agenda' ? 'checklist' : 'followups')) d = await getDoc(); } catch (e) { console.error('[ai]', e.message); }
  }
  const meeting = meetingId ? d.meetings.find((m) => m.id === meetingId) : null;
  if (kind !== 'link' && !meeting) throw new Error('회의를 찾을 수 없습니다.');
  const targets = d.members.filter((m) => m.active && okEmail(m.email) && (!memberIds?.length || memberIds.includes(m.id)));
  if (!targets.length) throw new Error('이메일이 등록된 임원이 없습니다. [임원] 탭에서 이메일을 넣어 주세요.');
  d = await ensureLinks(targets.map((m) => m.id));
  const sent = [], failed = [];
  for (const t0 of targets) {
    const m = d.members.find((x) => x.id === t0.id);
    const link = linkOf(m, appUrl);
    const mail = kind === 'agenda' ? agendaMail(d, meeting, m, link) : kind === 'result' ? resultMail(d, meeting, m, link) : linkMail(d, m, link);
    try { await sendMail({ to: m.email, ...mail, replyTo: d.settings.replyTo }); sent.push(m.id); }
    catch (e) { failed.push(m.name || m.title); console.error('[mail]', e.message); }
  }
  const skipped = d.members.filter((m) => m.active && !okEmail(m.email) && (!memberIds?.length || memberIds.includes(m.id))).map((m) => m.name || m.title);
  await updateDoc((x) => {
    const mt = meetingId && x.meetings.find((m) => m.id === meetingId);
    if (mt && sent.length && kind === 'agenda') { mt.agendaSentAt = new Date().toISOString(); if (mt.status === 'draft') mt.status = 'planned'; }
    if (mt && sent.length && kind === 'result') { mt.resultSentAt = new Date().toISOString(); if (mt.status !== 'closed') mt.status = 'closed'; x.items.forEach((i) => { if (i.meetingId === mt.id && i.outcome !== 'open' && !i.resultMailedAt) i.resultMailedAt = mt.resultSentAt; }); autoCarry(x); }
    x.mailLog.push({ at: new Date().toISOString(), kind, meetingId: meetingId || '', sent: sent.length, failed: failed.length, auto });
    return x;
  });
  return { sent: sent.length, failed, skipped };
}

// 기한 하루 전 알림 (자동)
export async function sendDueReminders(appUrl, tomorrow) {
  const d0 = await getDoc();
  const due = d0.tasks.filter((t) => t.due === tomorrow && t.status !== 'done' && t.remindedFor !== tomorrow);
  if (!due.length || !mailReady()) return 0;
  const people = d0.members.filter((m) => m.active && okEmail(m.email) && due.some((t) => isMine(t, m) && t.unit !== 'all'));
  if (!people.length) return 0;
  const d = await ensureLinks(people.map((m) => m.id));
  let n = 0;
  for (const p of people) {
    const m = d.members.find((x) => x.id === p.id);
    const mine = due.filter((t) => isMine(t, m) && t.unit !== 'all');
    try { await sendMail({ to: m.email, ...reminderMail(d, m, mine, linkOf(m, appUrl) + '#tasks') }); n++; } catch (e) { console.error('[remind]', e.message); }
  }
  await updateDoc((x) => { x.tasks.forEach((t) => { if (due.some((u) => u.id === t.id)) t.remindedFor = tomorrow; }); return x; });
  return n;
}

// 투표 요청: 열린 투표마다 아직 안 한 Core 임원에게, 사람마다 한 통으로 묶어서
export async function deliverVotes({ itemIds, appUrl, auto = false }) {
  let d = await getDoc();
  const items = pendingVotes(d).filter((i) => !itemIds?.length || itemIds.includes(i.id));
  if (!items.length) throw new Error('투표가 열려 있는 안건이 없습니다.');
  const who = d.members.filter((m) => m.active && m.type === 'core' && items.some((i) => !i.votes[m.id]));
  if (!who.length) throw new Error('모든 Core 임원이 이미 투표했어요.');
  const targets = who.filter((m) => okEmail(m.email));
  const skipped = who.filter((m) => !okEmail(m.email)).map((m) => m.name || m.title);
  if (!targets.length) throw new Error('투표 안 한 임원의 이메일이 없습니다. [임원] 탭에서 넣어 주세요.');
  d = await ensureLinks(targets.map((m) => m.id));
  const sent = [], failed = [];
  for (const t0 of targets) {
    const m = d.members.find((x) => x.id === t0.id);
    const mine = items.filter((i) => !i.votes[m.id]);
    try { await sendMail({ to: m.email, ...voteMail(d, m, mine, linkOf(m, appUrl)), replyTo: d.settings.replyTo }); sent.push(m.id); }
    catch (e) { failed.push(m.name || m.title); console.error('[mail]', e.message); }
  }
  await updateDoc((x) => {
    if (sent.length) x.items.forEach((i) => { if (items.some((k) => k.id === i.id)) i.voteRequestedAt = new Date().toISOString(); });
    x.mailLog.push({ at: new Date().toISOString(), kind: 'vote', meetingId: '', sent: sent.length, failed: failed.length, auto });
    return x;
  });
  return { sent: sent.length, failed, skipped };
}

// 투표 결과: 활동 중인 임원 전체에게 (결과만)
export async function deliverVoteResults({ itemIds, appUrl, auto = false }) {
  let d = await getDoc();
  const items = itemIds?.length ? d.items.filter((i) => itemIds.includes(i.id) && i.kind === 'decision' && i.outcome !== 'open') : unmailedResults(d);
  if (!items.length) throw new Error('알릴 투표 결과가 없어요. 먼저 가결·부결·보류를 기록해 주세요.');
  const act = d.members.filter((m) => m.active);
  const targets = act.filter((m) => okEmail(m.email));
  const skipped = act.filter((m) => !okEmail(m.email)).map((m) => m.name || m.title);
  if (!targets.length) throw new Error('이메일이 있는 임원이 없습니다. [임원] 탭에서 넣어 주세요.');
  d = await ensureLinks(targets.map((m) => m.id));
  const sent = [], failed = [];
  for (const t0 of targets) {
    const m = d.members.find((x) => x.id === t0.id);
    try { await sendMail({ to: m.email, ...voteResultMail(d, m, items, linkOf(m, appUrl)), replyTo: d.settings.replyTo }); sent.push(m.id); }
    catch (e) { failed.push(m.name || m.title); console.error('[mail]', e.message); }
  }
  await updateDoc((x) => {
    const at = new Date().toISOString();
    if (sent.length) x.items.forEach((i) => { if (items.some((k) => k.id === i.id)) i.resultMailedAt = at; });
    x.mailLog.push({ at, kind: 'voteResult', meetingId: '', sent: sent.length, failed: failed.length, auto });
    return x;
  });
  return { sent: sent.length, failed, skipped };
}
