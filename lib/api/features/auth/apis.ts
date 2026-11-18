/**
 * Hub 인증 API — 모의지원앱은 Hub를 토큰 발급자로 직접 사용
 * 이메일 직접 로그인 + Google/회원가입의 Hub 브라우저 SSO 코드 교환
 */

import { hubPublicClient, hubAuthClient } from '../../instances';
import {
  setTokens,
  clearTokens,
  updateTokenCache,
  clearTokenCache,
} from '../../token-manager';
import { IApiResponse, ILoginResponse, IHubMember } from './interfaces';
import axios from 'axios';
import { config } from '../../config';

/** Hub DTO는 camelCase. 공통 snake_case 변환을 거치지 않는다. */
export const exchangeHubSsoAPI = async (code: string): Promise<void> => {
  const response = await axios.post<IApiResponse<ILoginResponse>>(
    `${config.apiUrlHub}/auth/sso/verify-code`,
    { code, serviceId: 'tmoji' },
    { timeout: config.timeout },
  );
  const result = response.data.data;
  if (!result?.accessToken || !result?.refreshToken) throw new Error('로그인 응답을 확인할 수 없습니다.');
  await setTokens(result.accessToken, result.refreshToken);
  updateTokenCache(result.accessToken, result.refreshToken);
};

/** 이메일 로그인 — 성공 시 토큰을 저장소+캐시에 반영 */
export const loginWithEmailAPI = async (
  email: string,
  password: string,
): Promise<ILoginResponse> => {
  const response = await hubPublicClient.post<IApiResponse<ILoginResponse>>(
    '/auth/login/email',
    { email, password },
  );
  const result = response.data.data;
  await setTokens(result.accessToken, result.refreshToken);
  updateTokenCache(result.accessToken, result.refreshToken);
  return result;
};

/** 내 정보 조회 (토큰 검증 겸용) */
export const fetchMeAPI = async (): Promise<IHubMember> => {
  const response = await hubAuthClient.get<IApiResponse<IHubMember>>('/auth/me');
  return response.data.data;
};

/** 로그아웃 — 서버 토큰 무효화 + 로컬 토큰 제거 */
export const logoutAPI = async (): Promise<void> => {
  try {
    await hubAuthClient.post('/auth/logout');
  } catch {
    // 서버 로그아웃 실패해도 로컬 토큰은 제거
  } finally {
    await clearTokens();
    clearTokenCache();
  }
};

/**
 * 회원 탈퇴 — 개인정보 익명화 + 계정 정지 + 모의지원 데이터 삭제 (복구 불가)
 * 성공 시 로컬 토큰도 제거
 */
export const withdrawAccountAPI = async (): Promise<void> => {
  await hubAuthClient.delete('/account/me');
  await clearTokens();
  clearTokenCache();
};
