// 처음 열 때 들어가는 데이터 — 노션 「🎙 Meetings · 회의와 결정」의 임원단 기록(11/10, 12/4)에서 옮김
// 이름·이메일은 비워 둠 (관리 화면 → 임원에서 채우기)
import { blankDoc } from './model';

const M = (id, unit, title, type = 'core', extra = {}) => ({ id, unit, title, type, name: '', email: '', ...extra });

export function seedDoc() {
  const d = blankDoc();
  d.members = [
    M('pastor', 'pastor', '담당 목회자 (의장)', 'core', { name: '안정현 목사', isPastor: true }),
    M('worship', 'worship', '예배국장'),
    M('grow', 'grow', '훈련국장'),
    M('go', 'go', '선교국장'),
    M('gather', 'gather', '친교국장', 'core', { name: '차수빈' }),
    M('faith', 'faith', '믿음 공동체장'),
    M('hope', 'hope', '소망 공동체장'),
    M('love', 'love', '사랑 공동체장'),
    M('shalom', 'shalom', '샬롬 공동체장', 'core', { active: false }),
    M('praise', 'praise', '찬양팀장', 'partner'),
    M('office', 'office', '행정간사', 'partner'),
    M('design', 'gather', '디자이너', 'partner'),
    M('jds', 'office', '전도사', 'partner'),
  ];

  // ---- 11/10 회의
  d.meetings.push({
    id: 'm1110', title: 'KDC 전환 및 2027 봄텀 순모임', date: '2026-11-10', time: '', place: '', status: 'closed',
    purpose: '12월 6일 KDC 예배 전환을 준비하고, 2027년 봄텀 순모임 일정과 공동체 편성 방향을 함께 검토한다.',
    notes: '미결: 3공동체 유지/2공동체 통합/혼합 순 편성의 최종 선택, 정확한 연령 경계, 공동체장 수, 순장 배치, 설문 문항·제작 도구·배포 담당자.',
    notionUrl: 'https://app.notion.com/p/4158196ead3c816abeaade7463aa4545',
  });
  d.items.push(
    {
      id: 'i1110a', meetingId: 'm1110', order: 0, title: '12/6 KDC 예배 전환 준비 점검', kind: 'report', unit: 'worship', minutes: 30, outcome: 'noted',
      narrative: '12월 6일(주일) 오후 2:30 KDC Hyssop Hall. 주보·포스터·예배 전 영상·예배 순서·순모임 장소·사역팀 실행 반경을 점검.',
      discussion: '예배 장소 변경에 따른 실행 현황을 확인하고, 기존 방식에서 유지할 것과 바꿔야 할 것을 점검함.',
    },
    {
      id: 'i1110b', meetingId: 'm1110', order: 1, title: '2027 봄텀 순모임 일정 및 공동체 구조 개편', kind: 'decision', unit: 'community', minutes: 45, outcome: 'held',
      narrative: '현재 믿음·소망·사랑 중심의 구성 방식을 재검토하고, 관계의 연속성·세대 간 교류·목양의 효과를 함께 살펴 2027년 봄텀 운영안을 마련.',
      discussion: '1안 기존 유지 / 2안 연령 무관 혼합 / 3안 마을형 / 4안 2개 연령 공동체를 비교. 3안은 팀 간 비교·연장자 부담 우려로 선호도가 낮아졌으나 정식 부결은 없음. 2개 공동체 시 공동체장 1인당 순장 10~12명 가능성 등 리더십 부담 우려.',
      decision: '서둘러 공동체를 전면 개편하지 않는다. 임원단이 충분히 숙고하고 순장 부담을 검토하며, 이번 텀 종료 무렵 약 5문항의 공식 설문으로 청년들의 의견을 들은 뒤 결정한다.',
    },
  );

  // ---- 12/4 후속 정리
  d.meetings.push({
    id: 'm1204', title: '전체회의 후속 실행 및 국별 담당 정리', date: '2026-12-04', time: '', place: '', status: 'closed',
    purpose: '지난 임원단 전체 회의의 결과를 정리하고, 국별 후속 실행과 담당을 확인한다.',
    notes: '다음 점검 질문: 12/13 선교 컨퍼런스 준비 / 12/20 식사 인원·예산·질문지·현장 담당 / 2027 봄텀 설문 담당과 초안 검토 일정.',
    notionUrl: 'https://app.notion.com/p/42c8196ead3c816e9447c626dc12549e',
  });
  const it = (id, order, title, kind, unit, outcome, decision, discussion = '') => ({ id, meetingId: 'm1204', order, title, kind, unit, outcome, decision, discussion });
  d.items.push(
    it('i1204a', 0, '12/6 KDC 예배 전환', 'report', 'worship', 'noted', '', '오후 2:30 KDC Hyssop Hall 예배 시작. 주보·포스터·영상·순서·순모임 공간·사역 동선 변경 점검.'),
    it('i1204b', 1, '12월 특새 및 대학부·청년부 연합 특송', 'report', 'praise', 'noted', '', '곡: 예수 나의 첫사랑 되시네. 순장들의 참여와 기도 독려, 폭우·이동 안전 우선.'),
    it('i1204c', 2, '12/20 연말 뱅큇 → 전체 공동체 모임 (감사의 식탁)', 'decision', 'gather', 'passed',
      '대규모 뱅큇 대신 Hyssop Hall에서 전체 공동체 모임으로 한다. 구성: 함께 식사 → 짧은 게임 → 순별 말씀·감사 나눔 → 롤링페이퍼/서로 축복하기 → 간단한 래플 → 목사님 마무리 말씀·기도.',
      '목표는 재미를 위한 대형 행사가 아니라 소외된 청년과 새가족까지 자연스럽게 어울리는 것 (시 103:2 · 행 2:42–47).'),
    it('i1204d', 3, '2027 봄텀 순모임 개편', 'decision', 'community', 'held', '공동체 개편을 성급히 결정하지 않는다. 청년부의 하나 됨과 순장 부담을 기준으로 검토.'),
    it('i1204e', 4, '봄텀 설문 (약 5문항)', 'discussion', 'office', 'noted', '', '텀 종료 무렵 간결한 공식 설문 준비 제안. 제작·배포 담당 미정.'),
    it('i1204f', 5, '공동체장 구조 (2공동체 시 공동체장/부공동체장)', 'discussion', 'community', 'held', '', '관리 순장 수와 협의·최종 결정 절차 검토 필요. 미결.'),
  );
  const T = (id, itemId, title, unit, due = '', helpers = '') => ({ id, meetingId: 'm1204', itemId, title, unit, due, helpers, status: 'todo', note: due ? '목표일은 역산한 권장일 (공식 마감 아님)' : '' });
  d.tasks.push(
    T('t1', 'i1204c', '12/20 전체 진행안·타임테이블과 기본 예산 초안', 'gather', '2026-12-08', '행정'),
    T('t2', 'i1204c', '공동체별 참석 예상 인원 및 배치 방식', 'community', '2026-12-09', '순장 · 친교국'),
    T('t3', 'i1204c', '식사 메뉴·수량·구매/수령/배식 동선·예산안', 'gather', '2026-12-10', '행정'),
    T('t4', 'i1204c', '한 장짜리 말씀·감사 나눔 질문지', 'grow', '2026-12-11', '목회자 방향 제시'),
    T('t5', 'i1204c', '롤링페이퍼·감사 카드 또는 서로 축복하기 방식', 'gather', '2026-12-11', '공동체장'),
    T('t6', 'i1204c', '짧은 게임과 래플 방식·물품', 'gather', '2026-12-13'),
    T('t7', 'i1204c', 'Hyssop Hall 좌석·현장 인력·진행 동선', 'gather', '2026-12-17', '예배국 · 공동체장'),
    T('t8', 'i1204c', '최종 안내문·주보·포스터 (목회자 최종 승인)', 'office', '2026-12-18', '디자인'),
    T('t9', 'i1204c', '12/20 공동체 모임 현장 운영 지원 범위 정리', 'worship'),
    T('t10', 'i1204c', '새가족·미정착 청년이 소외되지 않도록 교제·좌석 운영 기획', 'gather'),
    T('t11', 'i1204d', '2027 봄텀 훈련 일정과 순모임 일정의 충돌 요소 검토', 'grow'),
    T('t12', '', '12월과 2027년 선교 사역 일정 충돌 여부 확인', 'go'),
    T('t13', '', '차기 선교팀장과 2027년 선교 일정 별도 보고 준비', 'go'),
    T('t14', 'i1204d', '2027 순 개편에 대한 순장들의 실제 목양 부담·관계 우려 정리', 'community'),
    T('t15', 'i1204d', '실제 공동체별 순원·순장·공동체장 현황 집계', 'community', '', '행정'),
    T('t16', 'i1204e', '5문항 설문 초안 및 문항 선정', 'office', '', '국장·간사 / 공동체장'),
    T('t17', '', '담당자·기한·완료 증빙을 각 국별로 수합', 'office'),
    T('t18', 'i1204c', '모임 식사 예산·지출안 취합 (결재 전 집행하지 않음)', 'office'),
  );

  // ---- 다음 회의 초안 (노션 12/4 '다음 점검에서 꼭 확인할 질문'에서)
  d.meetings.push({ id: 'mnext', title: '임원단 정기회의', date: '', time: '19:30', place: '', status: 'draft', purpose: '12월 사역 점검과 2027 봄텀 준비' });
  const N = (id, order, title, kind, unit, minutes, narrative = '') => ({ id, meetingId: 'mnext', order, title, kind, unit, minutes, narrative });
  d.items.push(
    N('n0', 0, '묵상과 기도', 'report', 'pastor', 10),
    N('n1', 1, '12/13 선교 컨퍼런스 — 식사와 행사 진행 준비 점검', 'report', 'go', 10),
    N('n2', 2, '12/20 감사의 식탁 — 식사 인원·예산·질문지·현장 담당 확인', 'discussion', 'gather', 15),
    N('n3', 3, '2027 봄텀 설문 — 담당과 초안 검토 일정', 'decision', 'office', 15, '약 5문항. 미확정안이 소문처럼 퍼지지 않도록 내부 검토와 공식 안내를 구분.'),
    N('n4', 4, '결정 및 액션 플랜 정리 · 클로징 기도', 'report', 'pastor', 10),
  );
  return d;
}
