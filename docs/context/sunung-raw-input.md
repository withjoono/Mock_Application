---
name: sunung-raw-input
description: 수능 원점수(가채점) 입력과 환산점수 자동 채움 — T정시 API 를 그대로 쓰는 구조, 계산을 맡기는 시점, 접수 전 예측, 남은 일
type: project
---

# 수능 원점수 입력 · 환산점수 자동 채움 (2026-11-25)

## 왜 만들었나 (사용자 결정)

성적 발표(2026-12-11) 전에는 학생이 **환산점수를 알 수 없다.** 가진 것은 가채점 원점수뿐인데 앱은 환산점수를 직접 넣으라고 했다.
→ **T모지 맨 앞에서 원점수를 받고, T정시와 똑같은 방식으로 환산점수를 만든다.** T정시(웹)는 유료, T모지는 무료다
(Jungsi `docs/context/product-and-pricing.md` — "무료로 안내할 수 있는 것은 T모지의 원점수 대학 예측·모의지원 등수").

## 구조 — 성적은 T정시와 같은 데이터다

```
[앱] 원점수 입력 ──POST /sunung/raw-input──▶ [T정시 백엔드] 원점수 저장 → 매칭표로 예상 표준점수·등급·백분위
[앱] 계산 요청   ──POST /jungsi/calculate──▶ [T정시 백엔드] 전 모집단위 환산점수 계산·저장
[앱] 대학 선택   ──GET /mock-application/jungsi/my-score──▶ [Hub] T정시가 저장한 내 환산점수·컷·위험도를 읽어 줌
```

| 무엇 | 어디 |
|---|---|
| 규칙(과목·배점·검사·등급·위험도 구간) — **T정시와 같은 값** | `lib/sunung.ts` |
| T정시 API 함수 | `lib/api/features/sunung/` (`jungsiAuthClient`) |
| 성적·계산 상태 | `lib/contexts/SunungScoreContext.tsx` |
| 입력 화면 | `screens/SunungRawInputScreen.tsx` (스택 이름 `SunungRawInput`) |
| 정시 화면 맨 앞 카드 | `components/SunungScoreCard.tsx` |
| 컷·위험도 표시 | `components/CutSummary.tsx` |
| 자동 채움·제출 스냅샷 | `screens/SeasonApplyScreen.tsx` |

- **T정시 코드는 고치지 않았다.** T정시가 원래 쓰던 API 를 그대로 부른다. 원본 화면은 Jungsi
  `jungsi-frontend/src/components/services/mock-exam/sunung-raw-form.tsx`, 서버 로직은 `jungsi-backend/src/modules/sunung/sunung-raw.ts`.
- 성적은 회원당 1벌이다. 앱에서 저장하면 T정시 웹에도 보이고, **수정 횟수(첫 입력 + 수정 1회, 학생·보호자 합산)도 함께 센다.**
- 인증: Hub 가 발급한 액세스 토큰을 T정시 백엔드에 그대로 보낸다(전 서비스가 JWT 시크릿 공유). 별도 로그인·코드 교환 없음.
- 요청 형식: T정시는 본문 snake_case, 쿼리 camelCase(`examPeriod`)를 **그대로** 받는다 → `jungsiAuthClient` 는 요청을 변환하지 않는다.
  Hub 클라이언트처럼 humps 를 걸면 `examPeriod` 가 `exam_period` 로 바뀌어 무시된다.

## 환산점수 계산을 맡기는 시점 — 아껴 쓴다

`POST /jungsi/calculate` 는 모집단위 수천 건을 돌고 **운영 중인 T정시 서버**가 처리한다. 앱을 열 때마다 부르지 않는다.

1. 앱에서 원점수를 저장한 직후
2. 불러온 성적이 "마지막으로 계산을 맡긴 성적"과 다를 때 — 성적 지문(해시)을 기기에 적어 두고 비교한다
   (T정시 웹에서 고쳤거나 매칭표가 바뀐 경우를 잡는다. 점수 자체는 기기에 저장하지 않는다)
3. Hub 가 `NOT_CALCULATED`·`STALE` 로 답했을 때

응답의 점수 목록(수천 건)은 파싱하지 않고 건수만 읽는다(`readCalculateSummary`).

## 지원 화면 동작

- 대학을 고르면 `my-score` 로 내 환산점수를 읽어 점수 칸에 채운다. 사용자가 고치면 직접 입력으로 취급한다.
- `status` 별: `READY` 채움 · `NO_SCORE` 원점수 입력 안내 · `NOT_CALCULATED`/`STALE` 계산 후 재조회 · `NOT_COMPUTABLE` 사유와 함께 직접 입력.
  조회가 실패하면 예전처럼 직접 입력한다(기능이 막히지 않는다).
- 제출에 성적 근거를 싣는다: 자동 값이면 `standardScoreSum`·`cumulativePercentile`·`riskScore` + `scoreSnapshot.source='TJUNGSI'`,
  직접 입력이면 `source='MANUAL'`. 컷(`minCut`=50%컷, `maxCut`=70%컷)은 두 경우 모두 저장한다.
- 자동 값은 화면에 소수 둘째 자리로 보이지만 **제출·예측에는 T정시가 계산한 값 그대로** 보낸다.
- **접수 기간이 아니어도 로그인 회원은 예측을 본다**(저장 없음, 비회원 체험과 같은 `guest/preview`). 예전에는 "접수 기간 외"로 잠겨
  원점수를 넣어도 할 수 있는 일이 없었다.

## 확인한 것 / 못 한 것

- `node --test tests/sunung.test.cjs` — 규칙(검사·등급·위험도·응답 읽기) 9건.
- react-native-web 으로 실제 화면을 띄운 시나리오 7건(임시 하네스, 저장소에 없음): 비회원·접수 전/중·성적 없음·계산 불가·수정 횟수 소진.
- **실제 기기·실제 계정으로는 돌려 보지 않았다.** 출시 전 확인: 로그인 → 원점수 저장 → 예상 성적 → 대학 선택 시 자동 채움.
  T정시 백엔드가 Hub 토큰을 받는다는 것은 코드·문서로 확인했고 실호출은 하지 않았다.

## 남은 일

- [ ] **12/11 이후 성적표 점수(표준점수) 입력 화면.** 지금은 원점수 입력만 있다. T정시는 발표 후 표준점수 입력으로 바뀐다
      (Jungsi `src/lib/score-release.ts`). T정시에 성적표 점수를 넣은 회원은 앱에서도 그 점수로 채워진다.
- [ ] **회원 탈퇴 시 수능 성적 삭제.** Hub `DELETE /account/me` 는 `ma_*` 만 지운다. T정시 스키마의 원점수·예상 성적·환산점수는 남는다.
      스토어 데이터 안전 항목(시험 성적 수집)도 함께 갱신할 것.
- [ ] 비회원은 원점수 입력을 못 한다(저장할 계정이 없다). 직접 입력 체험은 그대로 된다.
- [ ] T정시가 `/sunung/raw-input`·`/jungsi/calculate` 응답을 바꾸면 이 앱이 깨진다 — T정시 쪽 문서에 "T모지도 쓴다"는 한 줄이 필요하다.
