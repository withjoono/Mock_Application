/**
 * 가·나·다군 한눈에 보기 · 지난 입결 — T정시(Jungsi) 백엔드 공개 API (읽기 전용)
 *
 * | 함수 | T정시 라우트 |
 * |---|---|
 * | `fetchGunAdmissions(gun)` | `GET /explore/regular?admission_type=가` (공개) |
 * | `fetchPastResults(id)` | `GET /jungsi/admissions/:id/previous-results` (공개) |
 * | `fetchMyStanding()` | `GET /sunung/standard?examPeriod=수능` (로그인) — 표점합·내 누백 |
 *
 * T정시 코드는 고치지 않는다. T정시가 응답 모양을 바꾸면 `lib/gun-overview.ts` 의 읽기 함수만 맞추면 된다.
 */

import { jungsiAuthClient, jungsiPublicClient } from '../../instances';
import {
  GunAdmission,
  OverviewGun,
  PastResultRow,
  normalizePastResults,
  positive,
  slimAdmission,
} from '../../../gun-overview';

/** 한 번 받은 군 목록은 앱이 떠 있는 동안 다시 받지 않는다 (목록은 하루에도 거의 바뀌지 않는다) */
const gunCache = new Map<OverviewGun, Promise<GunAdmission[]>>();
const pastCache = new Map<number, Promise<PastResultRow[]>>();

export function fetchGunAdmissions(gun: OverviewGun, force = false): Promise<GunAdmission[]> {
  const cached = gunCache.get(gun);
  if (cached && !force) return cached;
  const job = jungsiPublicClient
    .get('/explore/regular', { params: { admission_type: gun } })
    .then((response) => {
      const body: any = response.data;
      const items: any[] = body?.data?.items ?? body?.items ?? [];
      return items
        .map((raw) => slimAdmission(raw, gun))
        .filter((a): a is GunAdmission => a != null && a.gunType === gun);
    });
  gunCache.set(gun, job);
  job.catch(() => {
    if (gunCache.get(gun) === job) gunCache.delete(gun);
  });
  return job;
}

export function fetchPastResults(admissionId: number): Promise<PastResultRow[]> {
  const cached = pastCache.get(admissionId);
  if (cached) return cached;
  const job = jungsiPublicClient
    .get(`/jungsi/admissions/${admissionId}/previous-results`)
    .then((response) => {
      const body: any = response.data;
      const data = body?.data ?? body;
      return normalizePastResults(data?.previousResults ?? data?.previous_results);
    });
  pastCache.set(admissionId, job);
  job.catch(() => {
    if (pastCache.get(admissionId) === job) pastCache.delete(admissionId);
  });
  return job;
}

export interface MyStanding {
  /** 표점합 (국어 + 수학 + 탐구 상위 2과목) */
  standardScoreSum: number;
  /** 내 누백 (상위 %) */
  cumulativePercentile: number;
}

/** T정시가 내 수능 성적(가채점 예상 성적 또는 성적표 점수)으로 낸 표점합·누백. 성적이 없으면 null */
export async function fetchMyStanding(): Promise<MyStanding | null> {
  const response = await jungsiAuthClient.get('/sunung/standard', { params: { examPeriod: '수능' } });
  const body: any = response.data;
  const data = body?.data && !Array.isArray(body.data) ? body.data : body;
  const sum = positive(data?.standardScoreSum);
  const pct = positive(data?.myCumulativePercentile);
  // 성적이 없으면 서버가 표점합 0 · 누백 0 또는 100 을 준다
  if (sum == null || pct == null || pct >= 100) return null;
  return { standardScoreSum: sum, cumulativePercentile: pct };
}
