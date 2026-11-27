/**
 * Axios 인스턴스 설정
 * - publicClient: 인증 불필요 (로그인, 회원가입 등)
 * - authClient: 인증 필요 (모든 인증된 API)
 * - springPublicClient: Spring 백엔드 공개 API
 * - springAuthClient: Spring 백엔드 인증 API
 */

import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { camelizeKeys, decamelizeKeys } from 'humps';
import { config } from './config';
import {
  getCachedAccessToken,
  getCachedRefreshToken,
  setAccessToken,
  setTokens,
  clearTokens,
  updateTokenCache,
  clearTokenCache,
} from './token-manager';
import { ERROR_CODES } from './error-codes';

// 로그아웃 콜백 (외부에서 주입)
let onLogout: (() => void) | null = null;

export const setLogoutHandler = (handler: () => void) => {
  onLogout = handler;
};

/**
 * Public API Client (인증 불필요) - NestJS 백엔드
 */
export const publicClient = axios.create({
  baseURL: config.apiUrlNest,
  timeout: config.timeout,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Authenticated API Client (인증 필요) - NestJS 백엔드
 */
export const authClient = axios.create({
  baseURL: config.apiUrlNest,
  timeout: config.timeout,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Hub Public API Client (인증 불필요) - Hub 백엔드 (SSO·모의지원)
 */
export const hubPublicClient = axios.create({
  baseURL: config.apiUrlHub,
  timeout: config.timeout,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Hub Authenticated API Client (인증 필요) - Hub 백엔드 (SSO·모의지원)
 */
export const hubAuthClient = axios.create({
  baseURL: config.apiUrlHub,
  timeout: config.timeout,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * T정시(Jungsi) 백엔드 Client (인증 필요) — 수능 원점수(가채점) 입력·환산점수 계산
 *
 * Hub 가 발급한 **같은 액세스 토큰**을 쓴다(Hub·위성앱 백엔드가 JWT 시크릿을 공유한다).
 * T정시 API 는 요청 키를 바꾸지 않고 받는다(본문은 snake_case, 쿼리는 camelCase 를 그대로) →
 * 이 클라이언트는 **요청을 변환하지 않고**, 응답만 camelCase 로 바꾼다.
 */
export const jungsiAuthClient = axios.create({
  baseURL: config.apiUrlJungsi,
  timeout: config.timeout,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * T정시(Jungsi) 백엔드 공개 Client (인증·키 변환 없음) — 군별 모집단위 목록·연도별 입결
 *
 * 군별 목록은 한 군에 수천 건(압축 전 약 9MB)이라 응답 키 변환(camelize)을 돌리지 않는다.
 * 화면용 값만 `lib/gun-overview.ts` 가 골라 읽는다.
 */
export const jungsiPublicClient = axios.create({
  baseURL: config.apiUrlJungsi,
  timeout: 60000,
  headers: {
    Accept: 'application/json',
  },
});

/**
 * Spring Public API Client (인증 불필요) - Spring 백엔드
 */
export const springPublicClient = axios.create({
  baseURL: config.apiUrlSpring,
  timeout: config.timeout,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Spring Authenticated API Client (인증 필요) - Spring 백엔드
 */
export const springAuthClient = axios.create({
  baseURL: config.apiUrlSpring,
  timeout: config.timeout,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * 케이스 변환 인터셉터 - Request (snake_case로 변환)
 */
const requestCaseInterceptor = (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
  if (config.data) {
    config.data = decamelizeKeys(config.data);
  }
  if (config.params) {
    config.params = decamelizeKeys(config.params);
  }
  return config;
};

/**
 * 케이스 변환 인터셉터 - Response (camelCase로 변환)
 */
const responseCaseInterceptor = (response: any) => {
  if (response.data && typeof response.data === 'object') {
    response.data = camelizeKeys(response.data);
  }
  return response;
};

/**
 * 케이스 변환 에러 인터셉터
 */
const responseCaseErrorInterceptor = (error: AxiosError) => {
  if (error.response?.data) {
    error.response.data = camelizeKeys(error.response.data);
  }
  return Promise.reject(error);
};

/**
 * 인증 Request 인터셉터
 */
const authRequestInterceptor = (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
  // 케이스 변환
  if (config.data) {
    config.data = decamelizeKeys(config.data);
  }
  if (config.params) {
    config.params = decamelizeKeys(config.params);
  }

  // Access Token 추가
  const accessToken = getCachedAccessToken();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  return config;
};

/**
 * 토큰 갱신 API 호출 — Hub POST /auth/refresh
 * 주의: Hub DTO가 camelCase(refreshToken)를 기대하므로
 * decamelize 인터셉터가 없는 bare axios로 호출한다.
 */
const refreshAccessToken = async (): Promise<string | null> => {
  try {
    const refreshToken = getCachedRefreshToken();
    if (!refreshToken) {
      return null;
    }

    const response = await axios.post(
      `${config.apiUrlHub}/auth/refresh`,
      { refreshToken },
      { timeout: config.timeout },
    );

    // SuccessResponseInterceptor 래핑: { success, data: { accessToken, refreshToken, ... } }
    const result = response.data?.data ?? response.data;
    if (result?.accessToken) {
      await setAccessToken(result.accessToken);
      if (result.refreshToken) {
        // 리프레시 토큰 회전(rotation) 반영
        await setTokens(result.accessToken, result.refreshToken);
        updateTokenCache(result.accessToken, result.refreshToken);
      } else {
        updateTokenCache(result.accessToken);
      }
      return result.accessToken;
    }

    return null;
  } catch (error) {
    console.error('토큰 갱신 실패:', error);
    return null;
  }
};

/**
 * 토큰 갱신은 한 번에 하나만 — Hub 와 T정시 요청이 동시에 401 을 받아도 리프레시 토큰을 한 번만 쓴다.
 * (각자 갱신하면 회전된 리프레시 토큰이 서로를 무효화해 멀쩡한 세션이 로그아웃될 수 있다.)
 */
let refreshInFlight: Promise<string | null> | null = null;
const refreshAccessTokenOnce = (): Promise<string | null> => {
  if (!refreshInFlight) {
    refreshInFlight = refreshAccessToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
};

/**
 * 로그아웃 처리
 */
const handleLogout = async () => {
  await clearTokens();
  clearTokenCache();
  onLogout?.();
};

/**
 * 인증 에러 Response 인터셉터 (토큰 갱신 포함)
 */
const authResponseErrorInterceptor = async (error: AxiosError) => {
  const originalRequest = error.config as any;

  // 에러 응답 데이터를 camelCase로 변환
  if (error.response?.data) {
    error.response.data = camelizeKeys(error.response.data);
  }

  // 401 에러 처리
  if (error.response?.status === 401) {
    const errorData = error.response.data as any;
    const errorCode = errorData?.detailCode;

    // C401: 토큰 만료 → 갱신 시도
    if (errorCode === ERROR_CODES.TOKEN_EXPIRED && !originalRequest._retry) {
      originalRequest._retry = true;

      const newAccessToken = await refreshAccessTokenOnce();
      if (newAccessToken) {
        // 새 토큰으로 원래 요청 재시도.
        // 재시도는 인터셉터가 없는 axios 로 나가므로 응답 키 변환을 여기서 해 준다
        // (빼먹으면 토큰 갱신 직후의 응답만 snake_case 로 와서 화면이 값을 읽지 못한다).
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return axios.request(originalRequest).then(responseCaseInterceptor);
      } else {
        // 갱신 실패 → 로그아웃
        await handleLogout();
        return Promise.reject(error);
      }
    }

    // C999: 유효하지 않은 토큰 → 로그아웃
    if (errorCode === ERROR_CODES.INVALID_TOKEN) {
      await handleLogout();
      return Promise.reject(error);
    }

    // C5050: 세션 만료 → 로그아웃
    if (errorCode === ERROR_CODES.SESSION_EXPIRED) {
      await handleLogout();
      return Promise.reject(error);
    }
  }

  return Promise.reject(error);
};

/**
 * T정시 Request 인터셉터 — 토큰만 붙인다 (키 변환 없음)
 */
const jungsiRequestInterceptor = (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
  const accessToken = getCachedAccessToken();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
};

/**
 * T정시 에러 Response 인터셉터
 * T정시 백엔드는 만료·무효 토큰을 구분하지 않고 401 만 준다 → 토큰을 한 번 갱신해 다시 보낸다.
 * 그래도 실패하면 그대로 돌려준다. 강제 로그아웃은 하지 않는다(세션 판정은 Hub 클라이언트의 몫).
 */
const jungsiResponseErrorInterceptor = async (error: AxiosError) => {
  const originalRequest = error.config as any;

  if (error.response?.data && typeof error.response.data === 'object') {
    error.response.data = camelizeKeys(error.response.data);
  }

  if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
    originalRequest._retry = true;
    const newAccessToken = await refreshAccessTokenOnce();
    if (newAccessToken) {
      return jungsiAuthClient.request(originalRequest);
    }
  }

  return Promise.reject(error);
};

// Public Client 인터셉터 설정
publicClient.interceptors.request.use(requestCaseInterceptor, (error) => Promise.reject(error));
publicClient.interceptors.response.use(responseCaseInterceptor, responseCaseErrorInterceptor);

// Auth Client 인터셉터 설정
authClient.interceptors.request.use(authRequestInterceptor, (error) => Promise.reject(error));
authClient.interceptors.response.use(responseCaseInterceptor, authResponseErrorInterceptor);

// Hub Public Client 인터셉터 설정
hubPublicClient.interceptors.request.use(requestCaseInterceptor, (error) => Promise.reject(error));
hubPublicClient.interceptors.response.use(responseCaseInterceptor, responseCaseErrorInterceptor);

// Hub Auth Client 인터셉터 설정
hubAuthClient.interceptors.request.use(authRequestInterceptor, (error) => Promise.reject(error));
hubAuthClient.interceptors.response.use(responseCaseInterceptor, authResponseErrorInterceptor);

// T정시 Auth Client 인터셉터 설정
jungsiAuthClient.interceptors.request.use(jungsiRequestInterceptor, (error) => Promise.reject(error));
jungsiAuthClient.interceptors.response.use(responseCaseInterceptor, jungsiResponseErrorInterceptor);

// Spring Public Client 인터셉터 설정
springPublicClient.interceptors.request.use(requestCaseInterceptor, (error) => Promise.reject(error));
springPublicClient.interceptors.response.use(responseCaseInterceptor, responseCaseErrorInterceptor);

// Spring Auth Client 인터셉터 설정
springAuthClient.interceptors.request.use(authRequestInterceptor, (error) => Promise.reject(error));
springAuthClient.interceptors.response.use(responseCaseInterceptor, authResponseErrorInterceptor);
