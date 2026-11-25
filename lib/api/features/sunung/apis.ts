/**
 * 수능 원점수(가채점) 입력 · 환산점수 계산 — T정시(Jungsi) 백엔드
 *
 * 성적은 T정시와 **같은 데이터**다(회원당 1벌). 여기서 저장하면 T정시 웹에도 그대로 보이고,
 * 수정 횟수(첫 입력 + 수정 1회, 학생·보호자 합산)도 T정시와 함께 센다.
 * 서버 쪽 규칙: Jungsi `docs/context/sunung-raw-input.md`, `score-edit-limit.md`.
 */

import { jungsiAuthClient } from '../../instances';
import { readCalculateSummary } from '../../../sunung';
import {
  IJungsiCalculateSummary,
  ISaveSunungRawInput,
  IScoreEditStatus,
  ISunungRawInputResponse,
} from './interfaces';

interface IApiResponse<T> {
  success: boolean;
  data: T;
}

/** T정시가 수능 성적을 저장하는 시험 구분 값 */
const EXAM_PERIOD = '수능';
/** 환산점수 계산은 모집단위 수천 건을 돈다 — 기본 타임아웃(30초)보다 넉넉히 */
const CALCULATE_TIMEOUT_MS = 90_000;

/** 저장된 원점수와 예상 성적 (읽을 때마다 서버가 현재 매칭표로 다시 맞춘다) */
export const fetchSunungRawInputAPI = async (): Promise<ISunungRawInputResponse> => {
  const response = await jungsiAuthClient.get<IApiResponse<ISunungRawInputResponse>>(
    '/sunung/raw-input',
  );
  return response.data.data;
};

/** 원점수 저장 → 서버가 예상 표준점수·등급·백분위를 만들어 수능 성적에 반영 */
export const saveSunungRawInputAPI = async (
  body: ISaveSunungRawInput,
): Promise<ISunungRawInputResponse> => {
  const response = await jungsiAuthClient.post<IApiResponse<ISunungRawInputResponse>>(
    '/sunung/raw-input',
    body,
  );
  return response.data.data;
};

/** 성적 수정 가능 횟수 (서버 집계) */
export const fetchScoreEditStatusAPI = async (): Promise<IScoreEditStatus> => {
  const response = await jungsiAuthClient.get<IApiResponse<IScoreEditStatus>>(
    '/sunung/edit-status',
    { params: { examPeriod: EXAM_PERIOD } },
  );
  return response.data.data;
};

/**
 * 저장된 수능 성적으로 전 모집단위 환산점수를 계산해 T정시에 저장한다.
 * (T정시 웹이 분석 화면에 들어갈 때 부르는 것과 같은 호출이다.)
 * 응답의 점수 목록은 쓰지 않으므로 문자열로만 받아 건수만 읽는다.
 */
export const calculateJungsiScoresAPI = async (): Promise<IJungsiCalculateSummary> => {
  const response = await jungsiAuthClient.post<string>('/jungsi/calculate', undefined, {
    params: { examPeriod: EXAM_PERIOD },
    timeout: CALCULATE_TIMEOUT_MS,
    responseType: 'text',
    transformResponse: [(data) => data],
  });
  return readCalculateSummary(response.data);
};
