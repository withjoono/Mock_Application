const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function loadSession(result) {
  const exchanged = [];
  const opened = [];
  const state = '01'.repeat(32);
  const mocks = {
    'react-native': { Platform: { OS: 'ios' } },
    'expo-constants': { default: { appOwnership: 'standalone' } },
    'expo-crypto': { getRandomBytesAsync: async () => new Uint8Array(32).fill(1) },
    'expo-web-browser': { openAuthSessionAsync: async (...args) => { opened.push(args); return result(state); } },
    './api/features/auth': { exchangeHubSsoAPI: async (code) => exchanged.push(code) },
    './api/config': { config: { hubWebsiteUrl: 'https://www.tskool.kr' } },
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/auth-session.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, require: (id) => mocks[id], URL });
  return { ...exports, exchanged, opened };
}
test('SSO 성공 시 현재 state를 확인하고 일회용 코드만 교환한다', async () => {
  const session = loadSession((state) => ({ type: 'success', url: `kr.tskool.mockapply://auth/callback?state=${state}&sso_code=SSO_valid` }));
  assert.equal(await session.openHubAuth('google'), true);
  assert.deepEqual(session.exchanged, ['SSO_valid']);
  const start = new URL(session.opened[0][0]);
  assert.equal(start.origin, 'https://www.tskool.kr');
  assert.equal(start.searchParams.get('state'), '01'.repeat(32));
});
test('취소 시 토큰 교환을 하지 않는다', async () => {
  const session = loadSession(() => ({ type: 'cancel' }));
  assert.equal(await session.openHubAuth('google'), false);
  assert.deepEqual(session.exchanged, []);
});
test('다른 state, 주소, 코드 누락을 거부한다', async () => {
  for (const url of [
    'kr.tskool.mockapply://auth/callback?state=wrong&sso_code=SSO_valid',
    `https://example.com/auth/callback?state=${'01'.repeat(32)}&sso_code=SSO_valid`,
    `kr.tskool.mockapply://auth/callback?state=${'01'.repeat(32)}`,
  ]) {
    const session = loadSession(() => ({ type: 'success', url }));
    await assert.rejects(session.openHubAuth('google'));
    assert.deepEqual(session.exchanged, []);
  }
});
