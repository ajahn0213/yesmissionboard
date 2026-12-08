'use client';
import { ITEM_KINDS, OUTCOMES, TASK_STATUS, unitName } from '@/lib/model';

export const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const Pill = ({ tone = 'muted', children, title }) => <span className={'pill t-' + tone} title={title}>{children}</span>;
export const KindPill = ({ kind }) => <Pill tone={ITEM_KINDS[kind]?.tone}>{ITEM_KINDS[kind]?.label}</Pill>;
export const OutcomePill = ({ outcome }) => (outcome && outcome !== 'open' ? <Pill tone={OUTCOMES[outcome].tone}>{OUTCOMES[outcome].label}</Pill> : null);
export const StatusPill = ({ status }) => <Pill tone={TASK_STATUS[status]?.tone}>{TASK_STATUS[status]?.label}</Pill>;
export const UnitTag = ({ unit }) => (unit ? <span className="small muted">{unitName(unit)}</span> : null);

export function VoteBar({ t }) {
  const total = Math.max(1, t.yes + t.no + t.abstain);
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <div className="vote-bar" role="img" aria-label={`찬성 ${t.yes}, 반대 ${t.no}, 기권 ${t.abstain}`}>
        <i className="y" style={{ width: `${(t.yes / total) * 100}%` }} />
        <i className="n" style={{ width: `${(t.no / total) * 100}%` }} />
        <i className="a" style={{ width: `${(t.abstain / total) * 100}%` }} />
      </div>
      <span className="small">찬성 <b>{t.yes}</b> · 반대 <b>{t.no}</b> · 기권 <b>{t.abstain}</b>{t.recuse ? <> · 회피 <b>{t.recuse}</b></> : null} <span className="muted">— Core {t.coreCount}명 중 {t.voters + (t.recuse || 0)}명 응답</span></span>
    </div>
  );
}

export function dueLabel(due, status) {
  if (!due) return null;
  const today = todayStr();
  const late = status !== 'done' && due < today;
  const [, m, d] = due.split('-').map(Number);
  return <span className={'small ' + (late ? 'due-late' : 'muted')}>{late ? '기한 지남 · ' : '기한 '}{m}/{d}</span>;
}

export function Toast({ msg }) { return msg ? <div className="toast" role="status">{msg}</div> : null; }
