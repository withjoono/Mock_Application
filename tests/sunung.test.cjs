const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

/** lib/sunung.ts 는 react-native 를 쓰지 않는 순수 로직이라 그대로 변환해 읽는다 */
function loadSunung() {
  const source = fs.readFileSync('lib/sunung.ts', 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: (id) => {
      throw new Error(`lib/sunung.ts 는 런타임 import 가 없어야 합니다: ${id}`);
    },
    Date,
    JSON,
    Number,
    RegExp,
    Math,
    Object,
    Error,
  });
  return exports;
}

const sunung = loadSunung();
const plain = (value) => JSON.parse(JSON.stringify(value));

const filled = {
  koreanElective: 'S2',
  koreanCommon: '70',
  koreanSelect: '22',
  mathElective: 'S4',
  mathCommon: '66',
  mathSelect: '26',
  englishRaw: '91',
  koreanHistoryRaw: '42',
  research1Code: 'S12',
  research1Raw: '47',
  research2Code: 'S14',
  research2Raw: '44',
  secondForeignCode: '',
  secondForeignRaw: '',
};

test('입력이 맞으면 T정시가 받는 본문 그대로 만든다', () => {
  const { body, error } = sunung.validateRawForm(filled);
  assert.equal(error, undefined);
  assert.deepEqual(plain(body), {
    korean_elective: 'S2',
    korean_common_raw: 70,
    korean_select_raw: 22,
    math_elective: 'S4',
    math_common_raw: 66,
    math_select_raw: 26,
    english_raw: 91,
    korean_history_raw: 42,
    research1_code: 'S12',
    research1_raw: 47,
    research2_code: 'S14',
    research2_raw: 44,
    second_foreign_code: null,
    second_foreign_raw: null,
  });
});

test('탐구 2 응시 안 함·제2외국어 선택은 그대로 반영한다', () => {
  const { body } = sunung.validateRawForm({
    ...filled,
    research2Code: '',
    research2Raw: '31', // 과목을 지웠으면 남아 있던 점수는 보내지 않는다
    secondForeignCode: 'S35',
    secondForeignRaw: '45',
  });
  assert.equal(body.research2_code, null);
  assert.equal(body.research2_raw, null);
  assert.equal(body.second_foreign_code, 'S35');
  assert.equal(body.second_foreign_raw, 45);
});

test('배점을 넘거나 비어 있는 칸은 서버로 보내지 않고 문장으로 알려 준다', () => {
  const error = (patch) => sunung.validateRawForm({ ...filled, ...patch }).error;
  assert.match(error({ koreanElective: '' }), /국어 선택과목/);
  assert.match(error({ koreanCommon: '77' }), /국어 공통 원점수를 0~76/);
  assert.match(error({ koreanSelect: '25' }), /국어 선택 원점수를 0~24/);
  assert.match(error({ mathCommon: '75' }), /수학 공통 원점수를 0~74/);
  assert.match(error({ mathSelect: '' }), /수학 선택 원점수를 0~26/);
  assert.match(error({ englishRaw: '101' }), /영어 원점수/);
  assert.match(error({ koreanHistoryRaw: '51' }), /한국사 원점수/);
  assert.match(error({ research1Code: '' }), /탐구 1 과목/);
  assert.match(error({ research1Raw: '4.5' }), /탐구 1 원점수/);
  assert.match(error({ research2Code: 'S12' }), /같은 과목/);
  assert.match(error({ research2Raw: '' }), /탐구 2 원점수/);
  assert.match(error({ secondForeignCode: 'S33', secondForeignRaw: '60' }), /제2외국어\/한문 원점수/);
  // 다른 영역의 과목 코드를 넣어도 통과하지 않는다
  assert.match(error({ koreanElective: 'S4' }), /국어 선택과목/);
  assert.match(error({ research1Code: 'S35' }), /탐구 1 과목/);
});

test('절대평가 등급은 T정시와 같은 구간이다', () => {
  assert.deepEqual([100, 90, 89, 80, 20, 0].map(sunung.englishGradeFromRaw), [1, 1, 2, 2, 8, 9]);
  assert.deepEqual([50, 40, 39, 35, 5, 4, 0].map(sunung.koreanHistoryGradeFromRaw), [1, 1, 2, 2, 8, 9, 9]);
  assert.deepEqual([50, 45, 44, 40, 5, 0].map(sunung.secondForeignGradeFromRaw), [1, 1, 2, 2, 9, 9]);
});

test('저장된 원점수를 폼으로 되돌리고 변경 여부를 판정한다', () => {
  const form = sunung.rawFormFromSaved({
    koreanElective: 'S2', koreanRaw: 92, koreanCommonRaw: 70, koreanSelectRaw: 22,
    mathElective: 'S4', mathRaw: 92, mathCommonRaw: 66, mathSelectRaw: 26,
    englishRaw: 91, koreanHistoryRaw: 42,
    research1Code: 'S12', research1Raw: 47, research2Code: 'S14', research2Raw: 44,
    secondForeignCode: null, secondForeignRaw: null,
  });
  assert.deepEqual(plain(form), filled);
  assert.equal(sunung.isSameRawForm(form, { ...filled }), true);
  assert.equal(sunung.isSameRawForm(form, { ...filled, englishRaw: '90' }), false);
  assert.equal(sunung.isSameRawForm(form, null), false);

  // 예전(총점만 저장) 데이터는 공통·선택 칸이 빈다 → 다시 입력받아야 한다
  const legacy = sunung.rawFormFromSaved({
    koreanElective: 'S1', koreanRaw: 90, koreanCommonRaw: null, koreanSelectRaw: null,
    mathElective: 'S6', mathRaw: 80, mathCommonRaw: null, mathSelectRaw: null,
    englishRaw: 0, koreanHistoryRaw: 0, research1Code: 'S20', research1Raw: 0,
    research2Code: null, research2Raw: null, secondForeignCode: null, secondForeignRaw: null,
  });
  assert.equal(legacy.koreanCommon, '');
  assert.equal(legacy.englishRaw, '0'); // 0점은 빈 칸이 아니다
  assert.match(sunung.validateRawForm(legacy).error, /국어 공통 원점수/);
});

test('위험도는 T정시와 같은 구간으로 판정한다', () => {
  const label = (risk) => sunung.riskVerdict(risk)?.label ?? null;
  assert.deepEqual([5, 4, 3, 2, 1, -1, -2, -3, -4, -5].map(label), [
    '안전', '안전', '적정', '적정', '소신', '소신', '위험', '위험', '결격', '결격',
  ]);
  assert.equal(sunung.riskVerdict(3).step, '+3단계');
  assert.equal(sunung.riskVerdict(-2).step, '-2단계');
  assert.equal(sunung.riskVerdict(3).tone, 'positive');
  assert.equal(sunung.riskVerdict(1).tone, 'caution');
  assert.equal(sunung.riskVerdict(-4).tone, 'negative');
  // 위험도가 없거나 범위를 벗어나면 판정하지 않는다
  assert.deepEqual([null, undefined, 0, 6, -6, 2.5].map(label), [null, null, null, null, null, null]);
});

test('환산점수 계산 응답은 목록을 파싱하지 않고 건수만 읽는다', () => {
  const body =
    '{"success":true,"data":{"memberId":"S26H000001","calculatedAt":"2026-11-25T06:00:00.000Z",' +
    '"totalUniversities":7920,"successCount":7410,"failedCount":510,' +
    '"scores":[{"universityId":1,"success":false,"result":"미적기하필수","successCount":1}]}}';
  assert.deepEqual(plain(sunung.readCalculateSummary(body)), {
    totalUniversities: 7920,
    successCount: 7410,
    failedCount: 510,
  });
  // 성적이 없으면 0건 — 예외가 아니다
  assert.equal(
    sunung.readCalculateSummary('{"success":true,"data":{"totalUniversities":0,"successCount":0,"failedCount":0,"scores":[]}}')
      .successCount,
    0,
  );
  // 서버가 실패로 답하면 그 문구로 실패한다
  assert.throws(
    () => sunung.readCalculateSummary('{"success":false,"statusCode":500,"message":"내부 서버 오류"}'),
    /내부 서버 오류/,
  );
  // 건수를 읽지 못해도(형식이 바뀌어도) 계산 성공 자체를 실패로 만들지 않는다
  assert.deepEqual(plain(sunung.readCalculateSummary('')), {
    totalUniversities: null,
    successCount: null,
    failedCount: null,
  });
});

test('수정 횟수 안내는 남은 횟수와 마지막 수정자를 함께 보여 준다', () => {
  assert.match(sunung.editLimitMessage({ used: 0, left: 2 }, null), /처음 입력한 뒤/);
  assert.match(sunung.editLimitMessage({ used: 1, left: 1 }, null), /수정 1회 남았습니다/);
  assert.match(sunung.editLimitMessage({ used: 2, left: 0 }, null), /모두 사용/);
  const withEditor = sunung.editLimitMessage(
    { used: 1, left: 1 },
    { at: '2026-11-20T03:00:00.000Z', source: 'raw', bySelf: true, editor: { kind: 'guardian', name: '김보호' } },
  );
  assert.match(withEditor, /마지막 수정 11\/20 · 보호자 김보호 \(나\)/);
});

test('예상 성적 요약과 환산점수 표기', () => {
  const lines = sunung.summarizeEstimate({
    complete: false,
    missing: ['생명과학 Ⅰ'],
    subjects: [
      { area: 'korean', code: 'S2', name: '언매', raw: 92, standardScore: 131, grade: 1, percentile: 97, basis: 'table', percentileBasis: 'table' },
      { area: 'english', code: 'S8', name: '영어', raw: 91, standardScore: null, grade: 1, percentile: null, basis: 'absolute', percentileBasis: null },
      { area: 'research1', code: 'S12', name: '생명과학 Ⅰ', raw: 47, standardScore: null, grade: null, percentile: null, basis: 'missing', percentileBasis: null },
    ],
  });
  assert.deepEqual(plain(lines), [
    { label: '언매', value: '131점 · 1등급' },
    { label: '영어', value: '1등급' },
    { label: '생명과학 Ⅰ', value: '계산 준비 중' },
  ]);
  assert.deepEqual(plain(sunung.summarizeEstimate(null)), []);
  assert.equal(sunung.formatConvertedScore(405.12345), '405.12');
  assert.equal(sunung.formatConvertedScore(512.4), '512.4');
  assert.equal(sunung.formatConvertedScore(700), '700');
});
