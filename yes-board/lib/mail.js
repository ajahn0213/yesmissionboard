// 메일 — 아젠다 · 회의 결과 · 개인 링크 · 기한 알림 (Gmail 앱 비밀번호) — 서버 전용
import { ITEM_KINDS, MEMBER_OUTCOMES as OUTCOMES, TASK_STATUS, unitName, meetingWhen, itemsOf, isMine, fmtDate, ownerOf, memberLabel, voteResultText } from './model';

export const mailReady = () => Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl = (s) => esc(s).replace(/\n/g, '<br>');

let transport;
export async function sendMail({ to, subject, html, text, replyTo }) {
  const nodemailer = (await import('nodemailer')).default;
  const user = process.env.GMAIL_USER.trim();
  const port = Number(process.env.GMAIL_SMTP_PORT || 465);
  transport = transport || nodemailer.createTransport({
    host: process.env.GMAIL_SMTP_HOST || 'smtp.gmail.com', port, secure: port === 465,
    auth: { user, pass: process.env.GMAIL_APP_PASSWORD.replace(/\s+/g, '') },
    tls: process.env.GMAIL_SMTP_HOST ? { rejectUnauthorized: false } : undefined,
  });
  try { await transport.sendMail({ from: { name: process.env.MAIL_FROM_NAME || 'YES Mission Board', address: user }, to, subject, html, text, replyTo: replyTo || undefined }); }
  catch (e) { transport = null; throw e; }
}

// ---------- 공통 틀
const TONE = { red: '#c11b32', blue: '#1f6f9f', yellow: '#8a5a00', green: '#1d7a37', muted: '#5f6a6e' };
const badge = (label, tone) => `<span style="display:inline-block;font-size:11px;font-weight:700;padding:2px 7px;border:1.5px solid ${TONE[tone] || '#112b32'};color:${TONE[tone] || '#112b32'};">${esc(label)}</span>`;
const button = (href, label) => `<a href="${esc(href)}" style="display:inline-block;background:#112b32;color:#fff;text-decoration:none;font-weight:700;padding:13px 20px;">${esc(label)}</a>`;
function frame({ eyebrow, title, sub, body, foot }) {
  return `<!doctype html><html lang="ko"><body style="margin:0;background:#f4f4f1;font-family:-apple-system,'Apple SD Gothic Neo','Pretendard','Malgun Gothic',sans-serif;color:#112b32;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;">
<tr><td style="height:5px;background:linear-gradient(90deg,#6cb8e6 25%,#f26544 25% 50%,#febc1e 50% 75%,#40b65a 75%);"></td></tr>
<tr><td style="padding:26px 26px 4px;font-size:11px;letter-spacing:.14em;font-weight:700;color:#6d7478;">${esc(eyebrow)}</td></tr>
<tr><td style="padding:4px 26px 4px;font-size:23px;font-weight:800;line-height:1.35;">${esc(title)}</td></tr>
${sub ? `<tr><td style="padding:2px 26px 14px;font-size:14px;color:#3a4c52;">${sub}</td></tr>` : ''}
<tr><td style="padding:0 26px 8px;font-size:15px;line-height:1.7;">${body}</td></tr>
<tr><td style="padding:16px 26px 28px;font-size:12px;color:#6d7478;line-height:1.6;border-top:1px solid #e2e2de;">${foot}</td></tr>
</table></td></tr></table></body></html>`;
}
const section = (title, inner) => `<div style="margin:18px 0 0;"><div style="font-size:13px;font-weight:800;padding-bottom:6px;border-bottom:2px solid #112b32;">${esc(title)}</div>${inner}</div>`;
const FOOT = '이 메일은 YES Mission Board(임원단) 앱에서 보냈습니다. 개인 링크는 본인만 쓰도록 다른 분께 전달하지 말아 주세요.';

// ---------- 아젠다 (회의 전)
export function agendaMail(d, meeting, member, link) {
  const items = itemsOf(d, meeting.id);
  const mine = items.filter((i) => ownerOf(d, i).member?.id === member.id);
  const toVote = items.filter((i) => i.kind === 'decision');
  const when = [meetingWhen(meeting), meeting.place].filter(Boolean).join(' · ');
  const list = items.map((i, k) => `<tr>
<td style="padding:10px 8px 10px 0;vertical-align:top;font-weight:800;color:#6d7478;width:22px;">${k + 1}</td>
<td style="padding:10px 0;border-bottom:1px solid #e2e2de;">
<div>${badge(ITEM_KINDS[i.kind].label, ITEM_KINDS[i.kind].tone)} ${i.unit ? `<span style="font-size:12px;color:#6d7478;">${esc(unitName(i.unit))}${i.presenter ? ' · ' + esc(i.presenter) : ''}</span>` : ''}${i.minutes ? ` <span style="font-size:12px;color:#6d7478;">· ${i.minutes}분</span>` : ''}</div>
<div style="font-weight:700;font-size:16px;margin-top:4px;">${esc(i.title)}</div>
${i.carryCount ? `<div style="font-size:12px;color:#8a5a00;margin-top:2px;font-weight:700;">↻ 지난 회의에서 넘어온 안건${i.carryCount > 1 ? ` (${i.carryCount}번째)` : ''}</div>` : ''}
${i.narrative ? `<div style="font-size:14px;color:#3a4c52;margin-top:4px;">${nl(i.narrative.length > 360 ? i.narrative.slice(0, 360) + '…' : i.narrative)}</div>` : ''}
${i.objective ? `<div style="font-size:13px;margin-top:4px;"><b>목표</b> ${esc(i.objective)}</div>` : ''}
${i.proposal ? `<div style="font-size:12px;margin-top:4px;">📎 제안서 전문은 앱에서 볼 수 있어요${i.proposalName ? ` (${esc(i.proposalName)})` : ''}</div>` : ''}
${ownerOf(d, i).member ? `<div style="font-size:12px;color:#6d7478;margin-top:4px;">책임자 ${esc(memberLabel(ownerOf(d, i).member))}</div>` : ''}
${i.checklist.length ? `<div style="font-size:13px;margin-top:6px;"><b>이 안건에서 정할 것</b><ul style="margin:4px 0 0;padding-left:18px;">${i.checklist.map((c) => `<li>${esc(c.text)}</li>`).join('')}</ul></div>` : ''}
${i.link ? `<div style="font-size:13px;margin-top:4px;"><a href="${esc(i.link)}" style="color:#1f6f9f;">참고 자료 열기</a></div>` : ''}
</td></tr>`).join('');
  const body = `
<p style="margin:0 0 6px;">${esc(member.name || member.title)}님, 이번 임원단 회의 아젠다를 미리 보내 드립니다. 매뉴얼대로 <b>모든 안건은 미리 읽은 문서를 바탕으로</b> 진행하니, 회의 전에 한 번 읽고 기도로 준비해 주세요.</p>
${meeting.purpose ? `<p style="margin:10px 0 0;padding:12px 14px;background:#f4f4f1;font-size:14px;"><b>회의 목표</b><br>${nl(meeting.purpose)}</p>` : ''}
${mine.length ? section('내가 책임자인 안건', mine.map((i) => `<div style="padding:8px 0;"><b>${esc(i.title)}</b> <span style="font-size:12px;color:#6d7478;">— ${esc(ITEM_KINDS[i.kind].label)}${i.minutes ? ` · ${i.minutes}분` : ''}</span>
${i.prepNote ? `<div style="font-size:13px;margin-top:4px;padding:8px 10px;background:#fff5d9;"><b>회의 전 준비</b> ${esc(i.prepNote)}</div>` : ''}</div>`).join('')) : ''}
${toVote.length && member.type === 'core' ? section('결정할 안건', `<p style="margin:8px 0 0;font-size:14px;">${toVote.length}개 안건은 Core 임원의 결정이 필요합니다. 출석 과반 찬성으로 가결되며, 담당 목회자의 최종 승인으로 확정됩니다. 본인·가족 등과 이해관계가 있으면 <b>회피</b>를 골라 주세요.</p>`) : ''}
${section('오늘의 순서', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${list || '<tr><td style="padding:10px 0;color:#6d7478;">안건 준비 중</td></tr>'}</table>`)}
${meeting.devotion ? `<p style="margin:16px 0 0;font-size:14px;"><b>묵상·기도</b> ${esc(meeting.devotion)}</p>` : ''}
<p style="margin:22px 0 0;">${button(link, '앱에서 아젠다·투표 열기')}</p>`;
  return {
    subject: `[임원단] ${fmtDate(meeting.date)} 회의 아젠다 — ${meeting.title}`,
    html: frame({ eyebrow: 'AGENDA · 회의 전 안내', title: meeting.title, sub: esc(when), body, foot: FOOT }),
    text: `${meeting.title} (${when})\n\n` + items.map((i, k) => `${k + 1}. [${ITEM_KINDS[i.kind].label}] ${i.title}${i.unit ? ' — ' + unitName(i.unit) : ''}`).join('\n') + `\n\n앱 열기: ${link}`,
  };
}

// ---------- 회의 결과 (회의 후)
export function resultMail(d, meeting, member, link) {
  const items = itemsOf(d, meeting.id);
  const decided = items.filter((i) => i.outcome !== 'open');
  const tasks = d.tasks.filter((t) => t.meetingId === meeting.id);
  const mine = tasks.filter((t) => isMine(t, member));
  const taskRow = (t) => `<li style="margin:4px 0;"><b>${esc(t.title)}</b> <span style="font-size:12px;color:#6d7478;">— ${esc(unitName(t.unit) || '담당 미정')}${t.helpers ? ' / 협력 ' + esc(t.helpers) : ''}${t.due ? ' · 기한 ' + esc(fmtDate(t.due)) : ''}</span>${t.why ? `<div style="font-size:12px;color:#6d7478;">${esc(t.why)}</div>` : ''}</li>`;
  const decRow = (i) => {
    const o = OUTCOMES[i.outcome];
    const vr = voteResultText(d, i);
    return `<div style="padding:10px 0;border-bottom:1px solid #e2e2de;">
<div>${badge(vr.headline || o.label, o.tone)} <b style="font-size:15px;">${esc(i.title)}</b></div>
${i.decision ? `<div style="font-size:14px;margin-top:4px;">${nl(i.decision)}</div>` : i.discussion ? `<div style="font-size:14px;color:#3a4c52;margin-top:4px;">${nl(i.discussion)}</div>` : ''}
</div>`;
  };
  const body = `
<p style="margin:0;">${esc(member.name || member.title)}님, 회의에서 정리된 결정과 할 일을 보내 드립니다. 가결된 안건은 담당 목회자의 최종 승인으로 효력이 생깁니다(내규 3장 3절).</p>
${section(`${member.name || member.title}님이 맡은 일 (${mine.length})`, mine.length ? `<ul style="margin:8px 0 0;padding-left:18px;">${mine.map(taskRow).join('')}</ul>` : '<p style="margin:8px 0 0;color:#6d7478;font-size:14px;">이번 회의에서 따로 맡은 일은 없어요.</p>')}
${section('결정 · 논의 결과', decided.map(decRow).join('') || '<p style="margin:8px 0 0;color:#6d7478;">정리된 결과가 없습니다.</p>')}
${tasks.length > mine.length ? section('전체 실행 과제', `<ul style="margin:8px 0 0;padding-left:18px;">${tasks.filter((t) => !mine.includes(t)).map(taskRow).join('')}</ul>`) : ''}
${meeting.notes ? section('미결 · 다음 점검', `<p style="margin:8px 0 0;font-size:14px;">${nl(meeting.notes)}</p>`) : ''}
${meeting.nextNote ? `<p style="margin:14px 0 0;font-size:14px;"><b>다음 회의</b> ${esc(meeting.nextNote)}</p>` : ''}
<p style="margin:22px 0 0;">${button(link, '앱에서 내 할 일 업데이트')}</p>`;
  return {
    subject: `[임원단] ${fmtDate(meeting.date)} 회의 결과 — 결정 ${decided.filter((i) => i.kind === 'decision').length} · 할 일 ${tasks.length}`,
    html: frame({ eyebrow: 'MINUTES · 회의 결과', title: meeting.title, sub: esc([meetingWhen(meeting), meeting.place].filter(Boolean).join(' · ')), body, foot: FOOT }),
    text: `${meeting.title} 결과\n\n[내가 맡은 일]\n` + (mine.map((t) => `- ${t.title}${t.due ? ' (' + fmtDate(t.due) + ')' : ''}`).join('\n') || '- 없음') + '\n\n[결정]\n' + decided.map((i) => `- ${OUTCOMES[i.outcome].label}: ${i.title}${i.decision ? ' — ' + i.decision : ''}`).join('\n') + `\n\n앱 열기: ${link}`,
  };
}

export function linkMail(d, member, link) {
  const body = `<p style="margin:0;">${esc(member.name || member.title)}님, YES Mission Board(임원단) 앱 개인 링크입니다.</p>
<ul style="margin:12px 0 0;padding-left:18px;font-size:14px;">
<li>회의 전 아젠다와 자료 보기</li><li>결정 안건 투표 (Core 임원)</li><li>회의에서 맡은 할 일 확인·진행 상황 업데이트</li><li>결정 기록(Decision Log) 찾아보기 · 안건 제안</li></ul>
<p style="margin:22px 0 0;">${button(link, '임원단 앱 열기')}</p>
<p style="margin:12px 0 0;font-size:13px;color:#6d7478;">비밀번호 없이 이 링크로 들어갑니다. 휴대폰 홈 화면에 추가해 두면 편해요.</p>`;
  return {
    subject: '[임원단] YES Mission Board 앱 개인 링크',
    html: frame({ eyebrow: 'YES MISSION BOARD', title: '임원단 앱에 오신 것을 환영합니다', body, foot: FOOT }),
    text: `YES Mission Board 앱 개인 링크: ${link}`,
  };
}

export function reminderMail(d, member, tasks, link) {
  const body = `<p style="margin:0;">${esc(member.name || member.title)}님, 내일까지인 할 일이 있어 알려 드려요.</p>
<ul style="margin:12px 0 0;padding-left:18px;">${tasks.map((t) => `<li><b>${esc(t.title)}</b> <span style="font-size:12px;color:#6d7478;">— ${esc(TASK_STATUS[t.status].label)} · 기한 ${esc(fmtDate(t.due))}</span></li>`).join('')}</ul>
<p style="margin:12px 0 0;font-size:14px;">끝났으면 앱에서 <b>완료</b>로, 도움이 필요하면 <b>도움 필요</b>로 바꿔 주세요.</p>
<p style="margin:22px 0 0;">${button(link, '내 할 일 열기')}</p>`;
  return { subject: `[임원단] 내일 기한 — ${tasks[0].title}${tasks.length > 1 ? ` 외 ${tasks.length - 1}건` : ''}`, html: frame({ eyebrow: 'REMINDER', title: '내일까지인 할 일', body, foot: FOOT }), text: tasks.map((t) => `- ${t.title} (${fmtDate(t.due)})`).join('\n') + `\n${link}` };
}

// 미뤄진 투표 요청: 아직 투표 안 한 Core 임원에게
export function voteMail(d, member, items, link) {
  const when = (i) => { const mt = d.meetings.find((m) => m.id === i.meetingId); return mt ? `${fmtDate(mt.date) || ''} ${mt.title}`.trim() : ''; };
  const body = `<p style="margin:0;">${esc(member.name || member.title)}님, 회의 때 결정하지 못하고 <b>투표로 정하기로 한 안건</b>이 있어요. 아래 버튼으로 들어가 투표를 완료해 주세요.</p>
${items.map((i) => `<div style="margin:14px 0 0;padding:12px 14px;border-left:4px solid #c11b32;background:#faf8f3;">
<div style="font-size:12px;color:#6d7478;">${esc(when(i))}${i.carryCount ? ' · ↻ 지난 회의에서 넘어온 안건' : ''}</div>
<div style="font-size:16px;font-weight:800;margin-top:2px;">${esc(i.title)}</div>
${i.narrative ? `<div style="font-size:13px;margin-top:6px;">${nl(i.narrative.slice(0, 500))}${i.narrative.length > 500 ? '…' : ''}</div>` : ''}
${i.objective ? `<div style="font-size:13px;margin-top:4px;"><b>정할 것</b> ${esc(i.objective)}</div>` : ''}
</div>`).join('')}
<p style="margin:22px 0 0;">${button(link, '투표하러 가기')}</p>
<p style="margin:12px 0 0;font-size:13px;color:#6d7478;">찬성 · 반대 · 기권 · 회피(이해충돌) 중에서 고를 수 있어요. 누가 무엇을 골랐는지는 담당 목회자만 보고, 임원에게는 결과(승인·보류·반대)만 알려 드려요.</p>`;
  return {
    subject: `[임원단] 투표 요청 — ${items[0].title}${items.length > 1 ? ` 외 ${items.length - 1}건` : ''}`,
    html: frame({ eyebrow: 'VOTE', title: '투표를 완료해 주세요', body, foot: FOOT }),
    text: `투표 요청:\n${items.map((i) => '- ' + i.title).join('\n')}\n${link}`,
  };
}

// 투표 결과 알림: 임원 전체에게 (결과만 — 누가 무엇을 골랐는지·표 수 없음)
export function voteResultMail(d, member, items, link) {
  const tone = { passed: ['#fff5d9', '#8a5a00'], approved: ['#e3f3e8', '#1b6b3a'], rejected: ['#fbe5e8', '#a3172b'], held: ['#e6eef8', '#1d4f8a'] };
  const rows = items.map((i) => {
    const vr = voteResultText(d, i); const [bg, fg] = tone[i.outcome] || ['#eee', '#333'];
    const owner = ownerOf(d, i).member;
    const tasks = d.tasks.filter((t) => t.itemId === i.id);
    const mine = tasks.filter((t) => isMine(t, member));
    return `<div style="margin:14px 0 0;padding:14px 16px;border:1px solid #e2e2de;">
<div style="display:inline-block;padding:4px 10px;background:${bg};color:${fg};font-weight:800;font-size:14px;">${esc(vr.headline)}</div>
<div style="font-size:16px;font-weight:800;margin-top:8px;">${esc(i.title)}</div>
<div style="font-size:13px;color:#6d7478;margin-top:2px;">${esc(vr.detail)}</div>
${i.decision ? `<div style="font-size:14px;margin-top:8px;"><b>결정 내용</b> ${nl(i.decision)}</div>` : ''}
${owner && ['passed', 'approved'].includes(i.outcome) ? `<div style="font-size:13px;margin-top:6px;">책임자 ${esc(memberLabel(owner))}${owner.id === member.id ? ' <b style="color:#c11b32;">(나)</b>' : ''}</div>` : ''}
${mine.length ? `<div style="font-size:13px;margin-top:6px;padding:8px 10px;background:#fff5d9;"><b>내가 할 일</b><ul style="margin:4px 0 0;padding-left:18px;">${mine.map((t) => `<li>${esc(t.title)}${t.due ? ' · ' + esc(fmtDate(t.due)) : ''}</li>`).join('')}</ul></div>` : ''}
</div>`;
  }).join('');
  const body = `<p style="margin:0;">${esc(member.name || member.title)}님, 임원단 투표 결과를 알려 드려요.</p>
${rows}
<p style="margin:16px 0 0;font-size:13px;color:#6d7478;">가결된 안건은 담당 목회자의 최종 승인으로 효력이 생깁니다(내규 3장 3절). 개인의 투표 내용은 공개하지 않아요.</p>
<p style="margin:20px 0 0;">${button(link, '앱에서 보기')}</p>`;
  return {
    subject: `[임원단] 투표 결과 — ${items[0].title} ${voteResultText(d, items[0]).headline}${items.length > 1 ? ` 외 ${items.length - 1}건` : ''}`,
    html: frame({ eyebrow: 'VOTE RESULT', title: '투표 결과', body, foot: FOOT }),
    text: items.map((i) => `${voteResultText(d, i).headline} — ${i.title}`).join('\n') + `\n${link}`,
  };
}
