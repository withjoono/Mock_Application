import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { exchangeHubSsoAPI } from './api/features/auth';
import { config } from './api/config';

export const HUB_CALLBACK = 'kr.tskool.mockapply://auth/callback';
export type HubAuthMethod = 'google' | 'register';

/** OAuth와 동일하게 현재 요청의 state와 고정된 복귀 주소를 모두 확인한다. */
export function readHubCallback(url: string, state: string): string {
  const callback = new URL(url);
  if (`${callback.protocol}//${callback.host}${callback.pathname}` !== HUB_CALLBACK || callback.searchParams.get('state') !== state) {
    throw new Error('로그인 요청을 확인할 수 없습니다. 다시 시작해주세요.');
  }
  const code = callback.searchParams.get('sso_code');
  if (!code || !/^SSO_[A-Za-z0-9_-]+$/.test(code)) throw new Error('로그인이 완료되지 않았습니다. 다시 시도해주세요.');
  return code;
}

/** 시스템 인증 브라우저. Google 비밀번호·토큰을 앱의 웹뷰에서 받지 않는다. */
export async function openHubAuth(method: HubAuthMethod): Promise<boolean> {
  if (Platform.OS === 'web' || Constants.appOwnership === 'expo') {
    throw new Error('이 인증은 설치된 앱에서 이용할 수 있습니다. 개발 중에는 개발 빌드를 사용해주세요.');
  }
  const state = Array.from(await Crypto.getRandomBytesAsync(32), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const start = new URL('/auth/mobile', config.hubWebsiteUrl);
  start.searchParams.set('state', state);
  start.searchParams.set('method', method);
  const result = await WebBrowser.openAuthSessionAsync(start.toString(), HUB_CALLBACK);
  if (result.type !== 'success') return false;
  const code = readHubCallback(result.url, state);
  await exchangeHubSsoAPI(code);
  return true;
}
