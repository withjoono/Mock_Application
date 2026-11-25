/**
 * 수능 원점수(가채점) 입력 규칙 — 화면과 무관한 순수 로직.
 *
 * T정시와 **같은 값**이어야 한다. 과목 코드·배점·등급 식·위험도 구간을 바꿀 때는 T정시를 먼저 확인할 것.
 *   - 웹 화면  : Jungsi `jungsi-frontend/src/components/services/mock-exam/sunung-raw-form.tsx`
 *   - 서버 검사: Jungsi `jungsi-backend/src/modules/sunung/sunung-raw.ts` (validateRawInput)
 *   - 위험도   : Jungsi `jungsi-frontend/src/lib/utils.ts` (getRiskText)
 *
 * 이 파일은 react-native 를 import 하지 않는다(node 테스트 `tests/sunung.test.cjs` 가 그대로 읽는다).
 */
import type {
  IJungsiCalculateSummary,
  ISaveSunungRawInput,
  IScoreEditStatus,
  ISunungRawEstimate,
  ISunungRawScores,
} from './api/features/sunung/interfaces';

export interface SunungSubject {
  code: string;
  label: string;
}

// ───────────────────────── 과목 ─────────────────────────

export const KOREAN_ELECTIVES: SunungSubject[] = [
  { code: 'S1', label: '화작' },
  { code: 'S2', label: '언매' },
];

export const MATH_ELECTIVES: SunungSubject[] = [
  { code: 'S4', label: '미적' },
  { code: 'S5', label: '기하' },
  { code: 'S6', label: '확통' },
];

export type ResearchType = 'science' | 'society' | 'vocational';

export const RESEARCH_TYPES: ResearchType[] = ['science', 'society', 'vocational'];

export const RESEARCH_TYPE_LABEL: Record<ResearchType, string> = {
  science: '과학탐구',
  society: '사회탐구',
  vocational: '직업탐구',
};

export const RESEARCH_SUBJECTS: Record<ResearchType, SunungSubject[]> = {
  science: [
    { code: 'S10', label: '물리학 Ⅰ' },
    { code: 'S11', label: '물리학 Ⅱ' },
    { code: 'S12', label: '생명과학 Ⅰ' },
    { code: 'S13', label: '생명과학 Ⅱ' },
    { code: 'S14', label: '지구과학 Ⅰ' },
    { code: 'S15', label: '지구과학 Ⅱ' },
    { code: 'S16', label: '화학 Ⅰ' },
    { code: 'S17', label: '화학 Ⅱ' },
  ],
  society: [
    { code: 'S18', label: '경제' },
    { code: 'S19', label: '동아시아사' },
    { code: 'S20', label: '사회·문화' },
    { code: 'S21', label: '생활과 윤리' },
    { code: 'S22', label: '세계사' },
    { code: 'S23', label: '세계지리' },
    { code: 'S24', label: '윤리와 사상' },
    { code: 'S25', label: '정치와 법' },
    { code: 'S26', label: '한국지리' },
  ],
  // 직업탐구는 입력·저장되지만 대학별 환산점수 계산에는 아직 반영되지 않는다 (T정시와 같음)
  vocational: [
    { code: 'S36', label: '성공적인 직업생활' },
    { code: 'S37', label: '농업 기초 기술' },
    { code: 'S38', label: '공업 일반' },
    { code: 'S39', label: '상업 경제' },
    { code: 'S40', label: '수산·해운 산업 기초' },
    { code: 'S41', label: '인간 발달' },
  ],
};

export const SECOND_FOREIGN_SUBJECTS: SunungSubject[] = [
  { code: 'S27', label: '독일어 Ⅰ' },
  { code: 'S28', label: '러시아어 Ⅰ' },
  { code: 'S29', label: '베트남어 Ⅰ' },
  { code: 'S30', label: '스페인어 Ⅰ' },
  { code: 'S31', label: '아랍어 Ⅰ' },
  { code: 'S32', label: '일본어 Ⅰ' },
  { code: 'S33', label: '중국어 Ⅰ' },
  { code: 'S34', label: '프랑스어 Ⅰ' },
  { code: 'S35', label: '한문 Ⅰ' },
];

export const researchTypeOfCode = (code: string | null | undefined): ResearchType | null =>
  RESEARCH_TYPES.find((type) => RESEARCH_SUBJECTS[type].some((s) => s.code === code)) ?? null;

// ───────────────────────── 배점 (2027 수능) ─────────────────────────

export const KOREAN_COMMON_MAX = 76;
export const KOREAN_SELECT_MAX = 24;
export const MATH_COMMON_MAX = 74;
export const MATH_SELECT_MAX = 26;
export const ENGLISH_MAX = 100;
export const FIFTY_POINT_MAX = 50; // 한국사·탐구·제2외국어/한문

/** 2027학년도 수능 성적 통지일 — 이날부터는 성적표의 표준점수가 기준이 된다 */
export const SCORE_RELEASE_ISO = '2026-12-11T00:00:00+09:00';
export const SCORE_RELEASE_LABEL = '12월 11일';
export const isScoreReleased = (now: number = Date.now()) =>
  now >= new Date(SCORE_RELEASE_ISO).getTime();

// ───────────────────────── 절대평가 등급 (원점수 → 등급) ─────────────────────────

const clampGrade = (grade: number) => Math.min(9, Math.max(1, grade));
/** 영어 100점: 90 이상 1등급, 10점 간격 */
export const englishGradeFromRaw = (raw: number) => clampGrade(10 - Math.floor(raw / 10));
/** 한국사 50점: 40 이상 1등급, 이후 5점 간격 */
export const koreanHistoryGradeFromRaw = (raw: number) => clampGrade(9 - Math.floor(raw / 5));
/** 제2외국어·한문 50점: 45 이상 1등급, 5점 간격 */
export const secondForeignGradeFromRaw = (raw: number) => clampGrade(10 - Math.floor(raw / 5));

// ───────────────────────── 입력 폼 ─────────────────────────

/** 화면의 입력값 (전부 문자열 — 빈 칸을 구분하기 위해) */
export interface RawFormState {
  koreanElective: string;
  koreanCommon: string;
  koreanSelect: string;
  mathElective: string;
  mathCommon: string;
  mathSelect: string;
  englishRaw: string;
  koreanHistoryRaw: string;
  research1Code: string;
  research1Raw: string;
  /** '' = 응시 안 함 */
  research2Code: string;
  research2Raw: string;
  /** '' = 선택 안 함 */
  secondForeignCode: string;
  secondForeignRaw: string;
}

export const EMPTY_RAW_FORM: RawFormState = {
  koreanElective: '',
  koreanCommon: '',
  koreanSelect: '',
  mathElective: '',
  mathCommon: '',
  mathSelect: '',
  englishRaw: '',
  koreanHistoryRaw: '',
  research1Code: '',
  research1Raw: '',
  research2Code: '',
  research2Raw: '',
  secondForeignCode: '',
  secondForeignRaw: '',
};

const numberText = (value: number | null | undefined) => (value == null ? '' : String(value));

/** 서버에 저장된 원점수 → 입력 폼 */
export const rawFormFromSaved = (raw: ISunungRawScores): RawFormState => ({
  koreanElective: raw.koreanElective ?? '',
  koreanCommon: numberText(raw.koreanCommonRaw),
  koreanSelect: numberText(raw.koreanSelectRaw),
  mathElective: raw.mathElective ?? '',
  mathCommon: numberText(raw.mathCommonRaw),
  mathSelect: numberText(raw.mathSelectRaw),
  englishRaw: numberText(raw.englishRaw),
  koreanHistoryRaw: numberText(raw.koreanHistoryRaw),
  research1Code: raw.research1Code ?? '',
  research1Raw: numberText(raw.research1Raw),
  research2Code: raw.research2Code ?? '',
  research2Raw: numberText(raw.research2Raw),
  secondForeignCode: raw.secondForeignCode ?? '',
  secondForeignRaw: numberText(raw.secondForeignRaw),
});

export const isSameRawForm = (a: RawFormState, b: RawFormState | null) =>
  !!b && (Object.keys(EMPTY_RAW_FORM) as (keyof RawFormState)[]).every((key) => a[key] === b[key]);

/** 0~max 정수면 숫자, 아니면 null */
export const intIn = (value: string, max: number): number | null => {
  const trimmed = value.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return parsed >= 0 && parsed <= max ? parsed : null;
};

const isOneOf = (subjects: SunungSubject[], code: string) => subjects.some((s) => s.code === code);

/** 입력 검사 — 통과하면 서버로 보낼 본문, 아니면 사용자에게 보여줄 문장 */
export function validateRawForm(v: RawFormState): { body?: ISaveSunungRawInput; error?: string } {
  if (!isOneOf(KOREAN_ELECTIVES, v.koreanElective)) return { error: '국어 선택과목을 골라 주세요.' };
  const koreanCommon = intIn(v.koreanCommon, KOREAN_COMMON_MAX);
  if (koreanCommon == null) {
    return { error: `국어 공통 원점수를 0~${KOREAN_COMMON_MAX} 사이로 입력해 주세요.` };
  }
  const koreanSelect = intIn(v.koreanSelect, KOREAN_SELECT_MAX);
  if (koreanSelect == null) {
    return { error: `국어 선택 원점수를 0~${KOREAN_SELECT_MAX} 사이로 입력해 주세요.` };
  }
  if (!isOneOf(MATH_ELECTIVES, v.mathElective)) return { error: '수학 선택과목을 골라 주세요.' };
  const mathCommon = intIn(v.mathCommon, MATH_COMMON_MAX);
  if (mathCommon == null) {
    return { error: `수학 공통 원점수를 0~${MATH_COMMON_MAX} 사이로 입력해 주세요.` };
  }
  const mathSelect = intIn(v.mathSelect, MATH_SELECT_MAX);
  if (mathSelect == null) {
    return { error: `수학 선택 원점수를 0~${MATH_SELECT_MAX} 사이로 입력해 주세요.` };
  }
  const english = intIn(v.englishRaw, ENGLISH_MAX);
  if (english == null) return { error: '영어 원점수를 0~100 사이로 입력해 주세요.' };
  const history = intIn(v.koreanHistoryRaw, FIFTY_POINT_MAX);
  if (history == null) return { error: '한국사 원점수를 0~50 사이로 입력해 주세요.' };

  if (!researchTypeOfCode(v.research1Code)) return { error: '탐구 1 과목을 골라 주세요.' };
  const research1 = intIn(v.research1Raw, FIFTY_POINT_MAX);
  if (research1 == null) return { error: '탐구 1 원점수를 0~50 사이로 입력해 주세요.' };

  let research2: number | null = null;
  if (v.research2Code) {
    if (!researchTypeOfCode(v.research2Code)) return { error: '탐구 2 과목이 올바르지 않습니다.' };
    if (v.research2Code === v.research1Code) {
      return { error: '탐구 1과 탐구 2에 같은 과목을 고를 수 없습니다.' };
    }
    research2 = intIn(v.research2Raw, FIFTY_POINT_MAX);
    if (research2 == null) return { error: '탐구 2 원점수를 0~50 사이로 입력해 주세요.' };
  }

  let secondForeign: number | null = null;
  if (v.secondForeignCode) {
    if (!isOneOf(SECOND_FOREIGN_SUBJECTS, v.secondForeignCode)) {
      return { error: '제2외국어/한문 과목이 올바르지 않습니다.' };
    }
    secondForeign = intIn(v.secondForeignRaw, FIFTY_POINT_MAX);
    if (secondForeign == null) {
      return { error: '제2외국어/한문 원점수를 0~50 사이로 입력해 주세요.' };
    }
  }

  return {
    body: {
      korean_elective: v.koreanElective,
      korean_common_raw: koreanCommon,
      korean_select_raw: koreanSelect,
      math_elective: v.mathElective,
      math_common_raw: mathCommon,
      math_select_raw: mathSelect,
      english_raw: english,
      korean_history_raw: history,
      research1_code: v.research1Code,
      research1_raw: research1,
      research2_code: v.research2Code || null,
      research2_raw: v.research2Code ? research2 : null,
      second_foreign_code: v.secondForeignCode || null,
      second_foreign_raw: v.secondForeignCode ? secondForeign : null,
    },
  };
}

// ───────────────────────── 수정 횟수 안내 ─────────────────────────

/** "11/20 · 학생 본인" / "11/20 · 보호자 ○○" — 기록이 없으면 null */
export function lastEditLabel(lastEdit: IScoreEditStatus['lastEdit']): string | null {
  if (!lastEdit) return null;
  const at = new Date(lastEdit.at);
  if (Number.isNaN(at.getTime())) return null;
  const date = `${at.getMonth() + 1}/${at.getDate()}`;
  const { kind, name } = lastEdit.editor;
  const who =
    kind === 'owner'
      ? '학생 본인'
      : kind === 'guardian'
        ? `보호자${name ? ` ${name}` : ''}`
        : kind === 'teacher'
          ? `선생님${name ? ` ${name}` : ''}`
          : name ?? '다른 계정';
  return `${date} · ${who}${lastEdit.bySelf && kind !== 'owner' ? ' (나)' : ''}`;
}

/** 수정 횟수 안내 문구 — 서버가 횟수를 셀 때(enforced)만 쓴다. 가채점은 첫 입력 1회 + 수정 1회 */
export function editLimitMessage(
  counts: { used: number; left: number },
  lastEdit: IScoreEditStatus['lastEdit'],
): string {
  const base =
    counts.used === 0
      ? '처음 입력한 뒤 학생과 학부모가 합쳐 한 번 고칠 수 있습니다.'
      : counts.left > 0
        ? `학생·학부모 합쳐 수정 ${counts.left}회 남았습니다.`
        : '수정 횟수를 모두 사용했습니다 (학생·학부모 합산).';
  const who = lastEditLabel(lastEdit);
  return who ? `${base} · 마지막 수정 ${who}` : base;
}

// ───────────────────────── 예상 성적 요약 ─────────────────────────

/** 홈 카드에 보여줄 과목별 한 줄 — 예: 국어(언매) 표준점수 131 */
export function summarizeEstimate(estimate: ISunungRawEstimate | null): { label: string; value: string }[] {
  if (!estimate) return [];
  return estimate.subjects.map((subject) => ({
    label: subject.name,
    value:
      subject.basis === 'missing'
        ? '계산 준비 중'
        : subject.basis === 'absolute'
          ? `${subject.grade}등급`
          : `${subject.standardScore}점 · ${subject.grade}등급`,
  }));
}

// ───────────────────────── 위험도 ─────────────────────────

export interface RiskVerdict {
  label: '안전' | '적정' | '소신' | '위험' | '결격';
  /** 예: +3단계 */
  step: string;
  tone: 'positive' | 'caution' | 'negative';
}

/** 위험도(-5~+5) → 판정. T정시와 같은 구간: +5·+4 안전, +3·+2 적정, +1·-1 소신, -2·-3 위험, -4·-5 결격 */
export function riskVerdict(risk: number | null | undefined): RiskVerdict | null {
  if (risk == null || !Number.isInteger(risk) || risk === 0 || risk < -5 || risk > 5) return null;
  const step = `${risk > 0 ? '+' : ''}${risk}단계`;
  if (risk >= 4) return { label: '안전', step, tone: 'positive' };
  if (risk >= 2) return { label: '적정', step, tone: 'positive' };
  if (risk >= -1) return { label: '소신', step, tone: 'caution' };
  if (risk >= -3) return { label: '위험', step, tone: 'negative' };
  return { label: '결격', step, tone: 'negative' };
}

// ───────────────────────── 환산점수 계산 응답 ─────────────────────────

/**
 * POST /jungsi/calculate 응답 본문(문자열)에서 건수만 읽는다.
 * 응답에는 모집단위 수천 건의 점수 목록이 실려 오는데 앱은 쓰지 않는다 — 통째로 파싱하지 않으려고 앞부분만 본다.
 * 실패 응답({ success: false })이면 예외.
 */
export function readCalculateSummary(body: unknown): IJungsiCalculateSummary {
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? '');
  // 점수 목록("scores") 앞부분만 본다 — 목록 안의 success:false(개별 모집단위 계산 실패)와 섞이지 않게
  const head = text.slice(0, 600).split('"scores"')[0];
  if (/^\s*\{\s*"success"\s*:\s*false/.test(head)) {
    const message = /"message"\s*:\s*"([^"]*)"/.exec(head)?.[1];
    throw new Error(message || '환산점수 계산에 실패했습니다.');
  }
  const count = (key: string) => {
    const match = new RegExp(`"${key}"\\s*:\\s*(\\d+)`).exec(head);
    return match ? Number(match[1]) : null;
  };
  return {
    totalUniversities: count('totalUniversities') ?? count('total_universities'),
    successCount: count('successCount') ?? count('success_count'),
    failedCount: count('failedCount') ?? count('failed_count'),
  };
}

/** 화면에 보여줄 환산점수 (소수 둘째 자리까지, 끝의 0 은 뗀다) */
export const formatConvertedScore = (score: number) => String(Math.round(score * 100) / 100);
