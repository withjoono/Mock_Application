/**
 * 가·나·다군 한눈에 보기 — 순수 로직 (react-native 를 쓰지 않아 node 테스트로 바로 읽는다)
 *
 * 자료는 T정시 공개 API 두 개다(이 앱은 읽기만 한다).
 *   - GET /explore/regular?admission_type=가   군별 모집단위 목록 (T정시 군별 탐색 1단계와 같은 자료)
 *   - GET /jungsi/admissions/:id/previous-results   모집단위의 연도별 입결
 *
 * T모지는 무료라 **지난 입결만** 보여준다 (2026-11-27 사용자 결정).
 * 목록 응답에 함께 오는 예상 최초컷·추합컷(`expected_cut_fill`)은 T정시 이용권 기능이라 **읽지 않는다.**
 * 대학별 유불리도 T정시에서만 보여준다.
 */

export type OverviewGun = '가' | '나' | '다';
export const OVERVIEW_GUNS: OverviewGun[] = ['가', '나', '다'];

export type FieldFilter = '전체' | '인문' | '자연' | '예체능';
export const FIELD_FILTERS: FieldFilter[] = ['전체', '인문', '자연', '예체능'];

export type CategoryFilter = '일반' | '특별';
export const CATEGORY_FILTERS: CategoryFilter[] = ['일반', '특별'];

/** 화면에 쓰는 모집단위 한 줄 — 지난 입결만 담는다 */
export interface GunAdmission {
  id: number;
  dataYear: number | null;
  gunType: OverviewGun;
  universityName: string;
  region: string;
  /** DB 계열: 인문 · 자연 · 공통 */
  field: string;
  /** 예체능(상세계열이 예체능이거나 실기가 들어가는 전형) */
  arts: boolean;
  /** 전형명으로 가른 특별전형 여부 (T정시 admission-kind.ts 와 같은 규칙) */
  special: boolean;
  admissionName: string;
  recruitmentName: string;
  recruitmentNumber: number | null;
  /** 작년 등록자 50%컷 · 70%컷 누백 (작을수록 상위) */
  pct50: number | null;
  pct70: number | null;
  /** 작년 50%컷 · 70%컷 환산점수 (올해 환산 기준으로 옮긴 값) */
  cut50: number | null;
  cut70: number | null;
  totalScore: number | null;
}

/** 대학(+계열) 한 묶음 — 그래프의 막대 하나 */
export interface UniversityGroup {
  key: string;
  universityName: string;
  region: string;
  field: string;
  units: GunAdmission[];
  /** 묶음 안 모집단위들의 작년 50%컷 누백 최소 ~ 70%컷 누백 최대. 입결이 없으면 null */
  lo: number | null;
  hi: number | null;
  /** '내 주변' 묶음일 때 이 대학(+계열)의 전체 모집단위 수 */
  totalUnits?: number;
}

export interface OverviewFilter {
  field: FieldFilter;
  category: CategoryFilter;
  /** 비면 전국 */
  regions: string[];
  keyword: string;
}

export const DEFAULT_FILTER: OverviewFilter = { field: '전체', category: '일반', regions: [], keyword: '' };

// ── 숫자 읽기 ───────────────────────────────────────────

/** 문자열·Decimal 문자열·숫자를 숫자로. 0 이하·NaN 은 자료 없음으로 본다 */
export const positive = (value: unknown): number | null => {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** snake_case·camelCase 어느 쪽 응답이든 읽는다 */
const pick = (raw: any, snake: string, camel: string): any =>
  raw?.[snake] !== undefined ? raw[snake] : raw?.[camel];

// ── 전형 종류 (T정시 jungsi-frontend/src/lib/admission-kind.ts 와 같은 규칙) ──

const SPECIAL_KEYS = [
  '농어촌', '기초', '차상위', '저소득', '기회균', '고른기회', '사회배려', '배려', '특성화', '특수교육', '장애',
  '재외', '북한', '새터민', '서해', '지역', '만학', '성인', '평생', '재직', '선취업', '보훈', '다문화', '군위탁',
  '실기', '실적', '미래인재', '국가', '특기', '교과', '학생부', '어촌', '이웃사랑', '사회통합', '균형', '취약',
  '다자녀', '정원외', '특별', '취업',
];

export const isSpecialAdmission = (admissionName?: string | null): boolean => {
  const n = (admissionName ?? '').replace(/[\s·・ㆍ]/g, '');
  return SPECIAL_KEYS.some((key) => n.includes(key));
};

export const isArtsPhysical = (a: {
  detailedFields?: string | null;
  admissionName?: string | null;
  selectionMethod?: string | null;
}): boolean =>
  (a.detailedFields ?? '').includes('예체능') ||
  (a.admissionName ?? '').includes('실기') ||
  (a.selectionMethod ?? '').includes('실기');

/** T정시 목록 응답 한 줄 → 화면용 한 줄. 예상 컷 칸은 일부러 옮기지 않는다 */
export function slimAdmission(raw: any, gun: OverviewGun): GunAdmission | null {
  const id = Number(raw?.id);
  if (!Number.isFinite(id)) return null;
  const university = raw?.university ?? raw?.ssUniversity ?? null;
  const admissionName = String(pick(raw, 'admission_name', 'admissionName') ?? '');
  const detailedFields = pick(raw, 'detailed_fields', 'detailedFields') ?? '';
  const selectionMethod = pick(raw, 'selection_method', 'selectionMethod') ?? '';
  let pct50 = positive(pick(raw, 'min_cut_percent', 'minCutPercent'));
  let pct70 = positive(pick(raw, 'max_cut_percent', 'maxCutPercent'));
  if (pct50 != null && pct70 != null && pct50 > pct70) [pct50, pct70] = [pct70, pct50];
  const recruitment = Number(pick(raw, 'recruitment_number', 'recruitmentNumber'));
  return {
    id,
    dataYear: positive(raw?.year),
    gunType: gun,
    universityName: String(university?.name ?? '-'),
    region: String(university?.region ?? ''),
    field: String(pick(raw, 'general_field_name', 'generalFieldName') ?? ''),
    arts: isArtsPhysical({ detailedFields, admissionName, selectionMethod }),
    special: isSpecialAdmission(admissionName),
    admissionName,
    recruitmentName: String(pick(raw, 'recruitment_name', 'recruitmentName') ?? ''),
    recruitmentNumber: Number.isFinite(recruitment) ? recruitment : null,
    pct50,
    pct70,
    cut50: positive(pick(raw, 'min_cut', 'minCut')),
    cut70: positive(pick(raw, 'max_cut', 'maxCut')),
    totalScore: positive(pick(raw, 'total_score', 'totalScore')),
  };
}

// ── 거르기 · 묶기 ───────────────────────────────────────

/** 계열: 인문·자연은 공통(둘 다 지원 가능)을 함께 보여준다. 예체능은 골랐을 때만 */
export const matchesField = (a: GunAdmission, field: FieldFilter): boolean => {
  if (field === '예체능') return a.arts;
  if (a.arts) return false;
  if (field === '전체') return true;
  return a.field === field || a.field === '공통';
};

export function filterAdmissions(list: GunAdmission[], f: OverviewFilter): GunAdmission[] {
  const keyword = f.keyword.replace(/\s/g, '');
  return list.filter(
    (a) =>
      matchesField(a, f.field) &&
      (f.category === '특별' ? a.special : !a.special) &&
      (f.regions.length === 0 || f.regions.includes(a.region)) &&
      (!keyword ||
        a.universityName.replace(/\s/g, '').includes(keyword) ||
        a.recruitmentName.replace(/\s/g, '').includes(keyword)),
  );
}

/** 대학 + 계열로 묶고, 작년 70%컷 누백이 높은(작은) 순으로. 입결 없는 묶음은 맨 뒤 */
export function groupByUniversity(list: GunAdmission[]): UniversityGroup[] {
  const map = new Map<string, UniversityGroup>();
  for (const a of list) {
    const key = `${a.universityName}|${a.region}|${a.field}`;
    let g = map.get(key);
    if (!g) {
      g = { key, universityName: a.universityName, region: a.region, field: a.field, units: [], lo: null, hi: null };
      map.set(key, g);
    }
    g.units.push(a);
    const lo = a.pct50 ?? a.pct70;
    const hi = a.pct70 ?? a.pct50;
    if (lo != null) g.lo = g.lo == null ? lo : Math.min(g.lo, lo);
    if (hi != null) g.hi = g.hi == null ? hi : Math.max(g.hi, hi);
  }
  const groups = Array.from(map.values());
  for (const g of groups) {
    g.units.sort((x, y) => (x.pct70 ?? 999) - (y.pct70 ?? 999) || x.recruitmentName.localeCompare(y.recruitmentName));
  }
  return groups.sort((a, b) => {
    if (a.hi == null && b.hi == null) return a.universityName.localeCompare(b.universityName);
    if (a.hi == null) return 1;
    if (b.hi == null) return -1;
    return a.hi - b.hi || (a.lo ?? 0) - (b.lo ?? 0);
  });
}

export const regionsOf = (list: GunAdmission[]): string[] => {
  const count = new Map<string, number>();
  for (const a of list) if (a.region) count.set(a.region, (count.get(a.region) ?? 0) + 1);
  return Array.from(count.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([region]) => region);
};

// ── 내 위치 주변 · 축 ────────────────────────────────────

/**
 * 내 누백 주변 구간 — 누백은 위로 갈수록 촘촘하므로 비율로 잡는다.
 * 예) 상위 1% → 0.2~2.2%, 3% → 1.2~5.6%, 10% → 4.7~17.5%
 */
export function nearWindow(p: number): [number, number] {
  return [Math.max(0, p * 0.5 - 0.3), Math.min(100, p * 1.7 + 0.5)];
}

export function isNear(g: Pick<UniversityGroup, 'lo' | 'hi'>, p: number): boolean {
  if (g.lo == null || g.hi == null) return false;
  const [lo, hi] = nearWindow(p);
  return g.lo <= hi && g.hi >= lo;
}

/**
 * 내 누백 주변 묶음 — 대학 안에서도 학과마다 컷이 크게 다르므로(의예 0.2% · 공대 40% …)
 * 주변 구간에 걸치는 **학과만** 남기고 막대 범위도 그 학과들로 다시 잡는다.
 */
export function nearGroups(groups: UniversityGroup[], p: number): UniversityGroup[] {
  const out: UniversityGroup[] = [];
  for (const g of groups) {
    const units = g.units.filter((a) => isNear({ lo: a.pct50 ?? a.pct70, hi: a.pct70 ?? a.pct50 }, p));
    if (units.length === 0) continue;
    let lo: number | null = null;
    let hi: number | null = null;
    for (const a of units) {
      const ulo = a.pct50 ?? a.pct70;
      const uhi = a.pct70 ?? a.pct50;
      if (ulo != null) lo = lo == null ? ulo : Math.min(lo, ulo);
      if (uhi != null) hi = hi == null ? uhi : Math.max(hi, uhi);
    }
    out.push({ ...g, units, lo, hi, totalUnits: g.units.length });
  }
  return out.sort((a, b) => (a.hi ?? 999) - (b.hi ?? 999) || (a.lo ?? 0) - (b.lo ?? 0));
}

export interface Axis {
  min: number;
  max: number;
  ticks: number[];
  /**
   * linear: 고른 간격('내 주변' 확대).
   * sqrt: 위로 갈수록 넓게 — 0~100% 전체를 그리면 상위권 대학이 왼쪽 끝에 몰리므로 제곱근 눈금을 쓴다.
   */
  scale?: 'linear' | 'sqrt';
}

/** 전체 보기 축 (0~100%, 제곱근 눈금) */
export const FULL_AXIS: Axis = { min: 0, max: 100, ticks: [0, 3, 10, 25, 50, 100], scale: 'sqrt' };

const niceStep = (span: number, count: number): number => {
  const raw = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return step * mag;
};

/**
 * 보이는 막대와 내 누백이 모두 들어가는 축 (왼쪽이 상위).
 * bounds 를 주면 그 구간으로 고정한다('내 주변' 확대 — 구간 밖으로 나가는 막대는 끝에서 잘린다).
 */
export function axisFor(
  groups: Pick<UniversityGroup, 'lo' | 'hi'>[],
  p: number | null,
  tickCount = 4,
  bounds?: [number, number],
): Axis {
  let min = Infinity;
  let max = -Infinity;
  if (bounds) {
    [min, max] = bounds;
  } else {
    for (const g of groups) {
      if (g.lo != null) min = Math.min(min, g.lo);
      if (g.hi != null) max = Math.max(max, g.hi);
    }
  }
  if (p != null) {
    min = Math.min(min, p);
    max = Math.max(max, p);
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] };
  const span = Math.max(max - min, 0.5);
  const step = niceStep(span, tickCount);
  const lo = Math.max(0, Math.floor((min - span * 0.04) / step) * step);
  const hi = Math.min(100, Math.ceil((max + span * 0.04) / step) * step);
  const ticks: number[] = [];
  for (let t = lo; t <= hi + step / 1000; t += step) ticks.push(Math.round(t * 1000) / 1000);
  return { min: lo, max: hi > lo ? hi : lo + step, ticks };
}

/** 축 위 위치 0~1 */
export const position = (axis: Axis, v: number): number => {
  const f = axis.scale === 'sqrt' ? (x: number) => Math.sqrt(Math.max(0, x)) : (x: number) => x;
  const span = f(axis.max) - f(axis.min) || 1;
  return Math.min(1, Math.max(0, (f(v) - f(axis.min)) / span));
};

export const formatPct = (v: number | null | undefined, digits = 2): string =>
  v == null ? '-' : `${Number(v.toFixed(digits))}%`;

// ── 작년 입결과 견준 내 위치 (예측이 아니라 지난 결과와의 비교) ──

export type StandTone = 'positive' | 'caution' | 'negative';
export interface Standing {
  label: string;
  tone: StandTone;
}

export function standingAgainstLastYear(a: Pick<GunAdmission, 'pct50' | 'pct70'>, p: number | null): Standing | null {
  if (p == null) return null;
  const c50 = a.pct50;
  const c70 = a.pct70 ?? a.pct50;
  if (c70 == null) return null;
  if (c50 != null && p <= c50) return { label: '작년 50%컷 안', tone: 'positive' };
  if (p <= c70) return { label: c50 != null ? '작년 50~70%컷 사이' : '작년 70%컷 안', tone: 'caution' };
  return { label: `작년 70%컷 밖 ${Number((p - c70).toFixed(2))}%p`, tone: 'negative' };
}

// ── 연도별 입결 ──────────────────────────────────────────

export interface PastResultRow {
  year: number;
  recruitment: number | null;
  /** 경쟁률 (지원자 / 모집) */
  competition: number | null;
  /** 충원 합격 인원(충원합격순위) */
  additional: number | null;
  /** 실질 경쟁률 = 지원자(모집×경쟁률) / (모집 + 충원) */
  realCompetition: number | null;
  cut50: number | null;
  cut70: number | null;
  totalScore: number | null;
  /** 그해 50%·70%컷의 누백 */
  pct50: number | null;
  pct70: number | null;
}

export function normalizePastResults(rows: any[] | null | undefined): PastResultRow[] {
  if (!Array.isArray(rows)) return [];
  const byYear = new Map<number, PastResultRow>();
  for (const r of rows) {
    const year = Number(r?.year);
    if (!Number.isFinite(year)) continue;
    const recruitment = positive(pick(r, 'recruitment_number', 'recruitmentNumber'));
    const competition = positive(pick(r, 'competition_ratio', 'competitionRatio'));
    const fillRaw = pick(r, 'additional_acceptance_rank', 'additionalAcceptanceRank');
    const fill = fillRaw == null || fillRaw === '' ? null : Number(fillRaw);
    const additional = fill != null && Number.isFinite(fill) && fill >= 0 ? fill : null;
    const realCompetition =
      recruitment != null && competition != null && additional != null
        ? (recruitment * competition) / (recruitment + additional)
        : null;
    const row: PastResultRow = {
      year,
      recruitment,
      competition,
      additional,
      realCompetition,
      cut50: positive(pick(r, 'converted_score_50_cut', 'convertedScore50Cut')),
      cut70: positive(pick(r, 'converted_score_70_cut', 'convertedScore70Cut')),
      totalScore: positive(pick(r, 'converted_score_total', 'convertedScoreTotal')),
      pct50: positive(pick(r, 'nubaek_50_cut', 'nubaek50Cut')),
      pct70: positive(pick(r, 'nubaek_70_cut', 'nubaek70Cut')),
    };
    if (!byYear.has(year)) byYear.set(year, row);
  }
  return Array.from(byYear.values()).sort((a, b) => b.year - a.year);
}

export const hasAnyPastValue = (r: PastResultRow): boolean =>
  [r.recruitment, r.competition, r.additional, r.cut50, r.cut70, r.pct50, r.pct70].some((v) => v != null);

export const formatRatio = (v: number | null): string => (v == null ? '-' : `${Number(v.toFixed(2))} : 1`);
export const formatScore = (v: number | null, digits = 2): string =>
  v == null ? '-' : String(Number(v.toFixed(digits)));
