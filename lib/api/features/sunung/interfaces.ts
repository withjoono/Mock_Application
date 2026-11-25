/**
 * 수능 원점수(가채점) 입력 · 환산점수 계산 — T정시(Jungsi) 백엔드 API 타입
 *
 * 화면과 규칙은 T정시 웹(jungsi-frontend `sunung-raw-form.tsx`)을 그대로 따른다.
 * 응답은 인터셉터가 camelCase 로 바꾼다. 요청 본문은 T정시가 받는 snake_case 그대로 보낸다.
 */

/** T정시에 저장된 원점수 (회원당 1벌 — T정시 웹과 같은 데이터) */
export interface ISunungRawScores {
  koreanElective: string;
  koreanRaw: number;
  /** 국어·수학 공통·선택 원점수 — 예전(총점만 받던) 저장분은 null */
  koreanCommonRaw: number | null;
  koreanSelectRaw: number | null;
  mathElective: string;
  mathRaw: number;
  mathCommonRaw: number | null;
  mathSelectRaw: number | null;
  englishRaw: number;
  koreanHistoryRaw: number;
  research1Code: string;
  research1Raw: number;
  research2Code: string | null;
  research2Raw: number | null;
  secondForeignCode: string | null;
  secondForeignRaw: number | null;
  updatedAt?: string;
}

export type SunungArea =
  | 'korean'
  | 'math'
  | 'english'
  | 'korean_history'
  | 'research1'
  | 'research2'
  | 'second_foreign';

export interface ISunungRawEstimatedSubject {
  area: SunungArea;
  code: string;
  name: string;
  raw: number;
  /** 국어·수학만 */
  commonRaw?: number | null;
  selectRaw?: number | null;
  standardScore: number | null;
  grade: number | null;
  percentile: number | null;
  /** table = 매칭표, absolute = 절대평가 등급 계산, missing = 매칭표에 그 원점수가 아직 없음 */
  basis: 'table' | 'absolute' | 'missing';
  percentileBasis: 'table' | 'fallback' | null;
}

export interface ISunungRawEstimate {
  subjects: ISunungRawEstimatedSubject[];
  /** 국어·수학·탐구가 모두 매칭표로 바뀌었는가 — 그래야 환산점수 계산에 쓰인다 */
  complete: boolean;
  /** 매칭표에 없는 과목 이름 */
  missing: string[];
}

/** GET·POST /sunung/raw-input 응답 */
export interface ISunungRawInputResponse {
  raw: ISunungRawScores | null;
  estimate: ISunungRawEstimate | null;
  /** 지금 환산점수 계산에 쓰이는 성적의 출처. raw = 가채점 예상 성적, standard = 성적표 점수, null = 쓸 성적 없음 */
  scoreSource: 'raw' | 'standard' | null;
  conversionReady: boolean;
  /** false 면 서버가 원점수 저장을 아직 준비하지 못했다 */
  available: boolean;
}

/** POST /sunung/raw-input 본문 (T정시가 받는 키 그대로) */
export interface ISaveSunungRawInput {
  korean_elective: string;
  korean_common_raw: number;
  korean_select_raw: number;
  math_elective: string;
  math_common_raw: number;
  math_select_raw: number;
  english_raw: number;
  korean_history_raw: number;
  research1_code: string;
  research1_raw: number;
  research2_code: string | null;
  research2_raw: number | null;
  second_foreign_code: string | null;
  second_foreign_raw: number | null;
}

/**
 * GET /sunung/edit-status — 성적 수정 가능 횟수 (서버 집계, 학생·보호자 합산)
 * 가채점(raw)과 성적표(standard)를 따로 세고, 각각 첫 입력 1회 + 수정 1회.
 * enforced=false 면 서버가 제한하지 않는다.
 */
export interface IScoreEditStatus {
  enforced: boolean;
  limit: number;
  raw: { used: number; left: number };
  standard: { used: number; left: number };
  lastEdit: {
    at: string;
    source: string;
    bySelf: boolean;
    editor: { kind: 'owner' | 'guardian' | 'teacher' | 'other'; name: string | null };
  } | null;
}

/** POST /jungsi/calculate 결과 요약 (대학별 점수 목록은 읽지 않는다) */
export interface IJungsiCalculateSummary {
  totalUniversities: number | null;
  successCount: number | null;
  failedCount: number | null;
}
