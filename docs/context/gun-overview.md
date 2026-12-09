---
name: gun-overview
description: 가·나·다군 한눈에 보기(작년 입결 그래프)·연도별 입결·T정시 안내 — 무료/유료 경계, 쓰는 T정시 공개 API, 화면 구조, 확인한 것
type: project
---

# 가·나·다군 한눈에 보기 · 연도별 입결 (2026-11-27)

## 사용자 결정 — 무료와 유료의 경계

- **T모지는 무료, T정시는 유료.** T모지로 사용자를 모아 T정시로 이끈다.
- T모지에서 보여주는 것: **내 환산점수, 지난 입결(연도별 컷·경쟁률·충원·실질 경쟁률), 모의지원 등수**.
- T모지에서 **보여주지 않는 것: 예측컷(올해 예상 최초컷·추합컷), 대학별 유불리.** 그 자리에는 "T정시에서 볼 수 있다"는 안내만 둔다
  (`components/TJungsiLockCard.tsx`).
- 가·나·다군은 T정시처럼 **그래프로 한눈에** 보여준다.

## 자료 — T정시 공개 API (읽기만, T정시 코드는 고치지 않음)

| 함수 (`lib/api/features/tjungsi/`) | T정시 라우트 | 비고 |
|---|---|---|
| `fetchGunAdmissions(gun)` | `GET /explore/regular?admission_type=가` (공개) | T정시 군별 탐색 1단계와 같은 자료. 한 군 3천여 건, 압축해서 0.4~0.7MB. 앱이 떠 있는 동안 군별로 한 번만 받는다 |
| `fetchPastResults(id)` | `GET /jungsi/admissions/:id/previous-results` (공개) | 연도별 모집·경쟁률·충원·50/70%컷·그해 누백 |
| `fetchMyStanding()` | `GET /sunung/standard?examPeriod=수능` (로그인) | 표점합·내 누백. `SunungScoreContext.standing` 이 성적을 불러오거나 저장할 때 함께 읽는다 |

- 공개 두 개는 `jungsiPublicClient`(인증·키 변환 없음)로 부른다. 목록이 커서 camelize 를 돌리지 않고
  `lib/gun-overview.ts` 의 `slimAdmission` 이 필요한 칸만 snake/camel 둘 다 읽는다.
- **목록 응답의 `expected_cut_fill`(예상 최초컷·추합컷)은 일부러 읽지 않는다.** 테스트가 이를 지킨다(`tests/gun-overview.test.cjs`).
- 막대 = js_admission `min_cut_percent`~`max_cut_percent`(작년 등록자 50%~70%컷을 누백으로 옮긴 값). T정시 군별 탐색 1단계 막대와 같다.

## 화면

- 입구: 정시 지원 화면의 `GunOverviewEntry`(가·나·다 버튼), 지원 시트 검색칸 아래 "작년 입결 그래프로 찾기".
- `screens/GunOverviewScreen.tsx` (스택 이름 `GunOverview`, 파라미터 `{ gun }`)
  - 대학(+계열)마다 막대 하나, 내 누백은 빨간 세로선. 왼쪽이 상위.
  - **내 주변**(기본, 내 누백이 있을 때): 내 누백의 0.5배~1.7배 구간에 걸치는 **학과만** 남기고 그 구간을 고른 간격으로 확대한다.
    대학 안에서 학과 컷이 크게 벌어져(의예 0.2% · 공대 40%) 대학 단위로 거르면 막대가 축 전체를 덮기 때문이다.
  - **전체 대학**: 0~100% 제곱근 눈금(상위권이 왼쪽 끝에 몰리지 않게).
  - 거르기: 계열(전체·인문·자연·예체능 — 인문·자연은 '공통' 포함, 예체능은 골랐을 때만), 일반/특별전형(T정시 `admission-kind.ts` 와 같은 규칙), 지역, 이름 검색.
  - 대학을 누르면 학과 카드: 작년 누백·환산컷, 작년 컷과 견준 내 위치(예측이 아니라 비교), 연도별 입결, "○군에 담기".
  - "○군에 담기" → `navigation.popTo('Home', { preselect })` → `SeasonApplyScreen` 이 그 모집단위로 지원 시트를 연다(이미 그 군에 지원했으면 안내).
  - 비회원·성적 없음: 누백을 직접 넣어 볼 수 있다(저장 안 함).
- 지원 카드·체험 카드·지원 시트에 "연도별 입결 보기"(`components/PastResultsPanel.tsx`)와 T정시 안내 한 줄.
- `CutSummary` 는 "작년 50%컷·70%컷", 위험도도 "작년 입결 기준"이라고 밝힌다.

## T정시 3일 무료 이용권 권유 (2026-12-09)

사용자 요청: "T모지에서 T정시 3일 무료 기능을 쓰라고 하는 유인". `TJungsiLockCard` 의 버튼·한 줄 안내가 모두
`https://tjungsi.kr/promo?coupon=TJ3DAY#preorder` 를 연다 — T정시 화면이 로그인 뒤 쿠폰을 자동 확인해 '3일 무료로 바로 열기' 한 번이면 열린다.
한 줄 안내는 지원 화면 '가·나·다군 한눈에 보기' 바로 아래에도 둔다. 쿠폰 규칙은 Jungsi `docs/context/coupons.md`.

## 스토어 정책 주의

App Store 3.1.3 은 무료 앱이 앱 밖 유료 서비스로 구매를 유도하는 버튼·링크를 제한한다. 그래서 앱 안 문구에는 가격·결제·이용권을
쓰지 않았고, "T정시 열기" 버튼은 `TJungsiLockCard.tsx` 의 `SHOW_TJUNGSI_LINK` 하나로 끌 수 있다. 심사에서 지적받으면 false 로.

## 확인한 것 / 못 한 것 (2026-11-27)

- `npx tsc --noEmit` 통과, `node --test tests/gun-overview.test.cjs tests/sunung.test.cjs tests/auth-session.test.cjs` 21건 통과.
- 웹 빌드(`expo export -p web`)를 390×844 로 띄워 확인: 로그인(누백 3.1%) — 입구 카드, 지원 카드 연도별 입결, 나군 내 주변·전체 대학,
  학과 펼치기·연도별 입결, "나군에 담기" → 지원 시트 자동 채움 / 비회원 — 다군, 누백 직접 입력(15%), 자연 계열, T정시 안내 카드.
  T정시 목록·연도별 입결은 운영 공개 API 실제 응답, Hub·성적 응답은 가짜로 넣었다. 콘솔 오류 0.
- **실제 기기·실제 계정으로는 돌려 보지 않았다.** 확인할 것: 저사양 안드로이드에서 군 목록(압축 전 6~9MB) 받기·파싱 시간.
