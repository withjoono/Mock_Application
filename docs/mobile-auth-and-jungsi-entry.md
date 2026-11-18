# 정시 바로 진입 · T스쿨 인증 연결 (2026-11-18)

## 화면

- 시작점은 `MainScreen`의 정시 시즌 로더 → `SeasonApplyScreen`이다. 종류 선택 화면은 표시하지 않는다.
- Hub 활성 시즌 중 `JUNGSI`만 사용한다. 열린 시즌 우선, 같은 상태면 최신 학년도·ID 순으로 고른다. 다른 종류나 개발용 데모로 대체하지 않는다.
- 정시 시즌이 없거나 네트워크 요청이 실패하면 안내와 재시도 버튼을 제공한다.
- 게스트는 가·나·다군 대학 검색과 예측을 체험한다. 계정 메뉴에서 로그인으로 진입하며, 로그인 성공 후 정시로 복귀한다.
- 로그인·회원가입 화면의 UI는 앱에 있고, 계정·인증·가입 절차는 T스쿨(Hub)이 소유한다.
- 계정 메뉴에 로그아웃과 두 단계 확인을 거치는 회원 탈퇴를 유지한다.

## 인증

| 선택 | 처리 |
|---|---|
| 이메일 로그인 | 기존 Hub `POST /auth/login/email` → `GET /auth/me` |
| Google로 계속하기 | 시스템 인증 브라우저의 Hub `/auth/mobile?method=google&state=…` → 기존 Firebase Google 인증 |
| 이메일로 회원가입 | Hub `/auth/mobile?method=register&state=…` → 기존 공식 가입 폼 (본인 인증·약관·프로필) |
| Google 신규 계정 | 기존 Hub Google 버튼의 신규 사용자 분기 → 공식 가입 폼 |

웹에서 가입·로그인이 완료되면 Hub 프런트가 기존 `POST /auth/sso/generate-code`에 `targetService: 'tmoji'`를 보낸다.
일회용 코드와 요청 state만 고정 복귀 주소 `kr.tskool.mockapply://auth/callback`에 붙인다.
앱은 주소·state·코드 형식을 확인한 뒤 `POST /auth/sso/verify-code`에 `{ code, serviceId: 'tmoji' }`를 보낸다.
토큰은 URL에 넣지 않고 기존 SecureStore 경로로 저장한다. 프로필 검증 실패 시 토큰을 정리한다.

앱 요청 state는 32바이트 난수다. Hub의 복귀 요청은 해당 브라우저 탭의 sessionStorage에 15분간 유지되고,
완료·취소·만료 시 지운다. 앱 연결 요청이 없는 일반 웹 로그인은 기존 흐름을 유지한다.
회원가입 및 Google 인증은 설치된 개발/스토어 빌드에서 사용한다. Expo Go와 웹 미리보기는 커스텀 앱 복귀 주소를 지원하지 않는다는 안내를 표시한다.

## Hub 쪽 변경

`Hub-Frontend/src/lib/mobile-auth.ts`, `routes/auth/mobile.tsx`와 기존 이메일 로그인·Google 로그인·가입 성공 분기를 변경했다.
`routeTree.gen.ts`는 Vite가 새 경로를 포함하도록 생성했다. 백엔드 계약·DB 변경은 없다.
`Hub-Frontend/scripts/test-mobile-auth.cjs`는 고정 복귀 주소, 일반 웹 로그인, state, 만료 및 코드 발급 실패를 확인한다.

## 배포 순서와 검증

1. Hub의 다른 작업과 분리해 이번 인증 변경만 프런트에 배포한다.
2. Expo scheme과 native module이 추가되었으므로 새 EAS 앱 바이너리를 만든다. production 프로필을 사용한다.
3. 설치된 iOS·Android에서 기존 이메일 계정, 기존 Google 계정, 신규 이메일/Google 가입, 취소 후 재시도를 확인한다.

로컬 검증 완료:

- 앱 TypeScript 검사, Hub TypeScript 검사 및 Vite 번들 빌드.
- production 환경으로 Android·iOS·웹 Expo export 성공 (스토어 업로드가 아닌 로컬 번들 검증).
- `node --test tests/auth-session.test.cjs`: 앱 콜백 검증 3개.
- Hub `node --test scripts/test-mobile-auth.cjs`: 복귀 처리 검증 3개.
- `npx playwright test tests/e2e/jungsi-entry.spec.ts --project="Mobile Chrome"`: 테스트 API로 정시 직접 진입·검색·예측, 계정 불일치 안내, 로그인·가입 이동 및 시즌 부재 검증.

실제 Google 계정 인증과 설치 앱으로의 복귀는 배포·새 앱 빌드 후 확인해야 한다. 테스트에서 실계정 가입·SMS 발송·모의지원 데이터 생성은 하지 않았다.
