const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

/** lib/gun-overview.ts 는 react-native 를 쓰지 않는 순수 로직이라 그대로 변환해 읽는다 */
function load() {
  const source = fs.readFileSync('lib/gun-overview.ts', 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: (id) => {
      throw new Error(`lib/gun-overview.ts 는 런타임 import 가 없어야 합니다: ${id}`);
    },
    Number,
    String,
    Math,
    Map,
    Array,
    Object,
    Infinity,
  });
  return exports;
}

const g = load();

const raw = (over = {}) => ({
  id: 1,
  year: 2027,
  admission_name: '수능(일반전형)',
  admission_type: '가',
  general_field_name: '인문',
  detailed_fields: '인문사회계열',
  selection_method: '수능100',
  recruitment_number: 30,
  recruitment_name: '경영학과',
  min_cut: '674.16000',
  max_cut: '670.66000',
  min_cut_percent: '2.6488',
  max_cut_percent: '3.2839',
  total_score: 1000,
  university: { name: '연세대(신촌)', region: '서울' },
  expected_cut_fill: { initial_percentile: 2.1, additional_percentile: 3.9 },
  ...over,
});

test('목록 한 줄을 화면용으로 줄이고 예상 컷 칸은 옮기지 않는다', () => {
  const a = g.slimAdmission(raw(), '가');
  assert.equal(a.universityName, '연세대(신촌)');
  assert.equal(a.pct50, 2.6488);
  assert.equal(a.pct70, 3.2839);
  assert.equal(a.cut50, 674.16);
  assert.equal(a.special, false);
  assert.equal(a.arts, false);
  const keys = Object.keys(a).join(',');
  assert.ok(!/expected|initial|additional/i.test(keys), `예상 컷 칸이 섞였다: ${keys}`);
});

test('camelCase 응답도 읽는다', () => {
  const a = g.slimAdmission(
    { id: 7, admissionName: '수능', generalFieldName: '자연', recruitmentName: '의예과', minCutPercent: '0.1', maxCutPercent: '0.2', university: { name: 'A대', region: '서울' } },
    '나',
  );
  assert.equal(a.field, '자연');
  assert.equal(a.pct70, 0.2);
  assert.equal(a.gunType, '나');
});

test('전형 종류와 예체능은 T정시와 같은 규칙으로 가른다', () => {
  assert.equal(g.isSpecialAdmission('수능(농어촌학생전형)'), true);
  assert.equal(g.isSpecialAdmission('수능(지역인재)'), true);
  assert.equal(g.isSpecialAdmission('수능(일반전형[일반계열])'), false);
  assert.equal(g.isArtsPhysical({ detailedFields: '예체능계열' }), true);
  assert.equal(g.isArtsPhysical({ admissionName: '실기/실적위주(실기우수자)' }), true);
});

test('계열 거르기: 인문·자연은 공통을 함께, 예체능은 골랐을 때만', () => {
  const list = [
    g.slimAdmission(raw({ id: 1, general_field_name: '인문' }), '가'),
    g.slimAdmission(raw({ id: 2, general_field_name: '공통' }), '가'),
    g.slimAdmission(raw({ id: 3, general_field_name: '자연' }), '가'),
    g.slimAdmission(raw({ id: 4, detailed_fields: '예체능계열' }), '가'),
    g.slimAdmission(raw({ id: 5, admission_name: '수능(농어촌)' }), '가'),
  ];
  const ids = (f) => g.filterAdmissions(list, { ...g.DEFAULT_FILTER, ...f }).map((a) => a.id);
  assert.deepEqual(ids({ field: '인문' }), [1, 2]);
  assert.deepEqual(ids({ field: '자연' }), [2, 3]);
  assert.deepEqual(ids({ field: '전체' }), [1, 2, 3]);
  assert.deepEqual(ids({ field: '예체능' }), [4]);
  assert.deepEqual(ids({ category: '특별' }), [5]);
  assert.deepEqual(ids({ keyword: '연세' }), [1, 2, 3]);
});

test('대학 묶음은 작년 70%컷 누백이 높은 순, 입결 없는 대학은 뒤로', () => {
  const list = [
    g.slimAdmission(raw({ id: 1, university: { name: 'B대', region: '서울' }, min_cut_percent: '10', max_cut_percent: '12' }), '가'),
    g.slimAdmission(raw({ id: 2, university: { name: 'A대', region: '서울' }, min_cut_percent: '2', max_cut_percent: '3' }), '가'),
    g.slimAdmission(raw({ id: 3, university: { name: 'A대', region: '서울' }, min_cut_percent: '4', max_cut_percent: '5' }), '가'),
    g.slimAdmission(raw({ id: 4, university: { name: 'C대', region: '부산' }, min_cut_percent: null, max_cut_percent: null }), '가'),
  ];
  const groups = g.groupByUniversity(list);
  assert.deepEqual(groups.map((x) => x.universityName), ['A대', 'B대', 'C대']);
  assert.equal(groups[0].lo, 2);
  assert.equal(groups[0].hi, 5);
  assert.equal(groups[2].lo, null);
});

test('내 주변 구간과 축', () => {
  const [lo, hi] = g.nearWindow(3);
  assert.ok(lo > 1 && lo < 1.5 && hi > 5 && hi < 6);
  const groups = [{ lo: 2, hi: 3.5 }, { lo: 20, hi: 25 }];
  assert.equal(g.isNear(groups[0], 3), true);
  assert.equal(g.isNear(groups[1], 3), false);
  const axis = g.axisFor([groups[0]], 3);
  assert.ok(axis.min <= 2 && axis.max >= 3.5);
  assert.ok(axis.ticks.length >= 2);
  assert.equal(g.position(axis, axis.min), 0);
  assert.equal(g.position(axis, axis.max), 1);
});

test('작년 입결과 견준 내 위치 (예측이 아니라 비교)', () => {
  const a = { pct50: 2.6, pct70: 3.3 };
  assert.equal(g.standingAgainstLastYear(a, 2.0).tone, 'positive');
  assert.equal(g.standingAgainstLastYear(a, 3.0).tone, 'caution');
  const out = g.standingAgainstLastYear(a, 4.0);
  assert.equal(out.tone, 'negative');
  assert.match(out.label, /0\.7%p/);
  assert.equal(g.standingAgainstLastYear(a, null), null);
  assert.equal(g.standingAgainstLastYear({ pct50: null, pct70: null }, 3), null);
});

test('연도별 입결: 실질 경쟁률 = 모집×경쟁률 ÷ (모집+충원), 최근 해부터', () => {
  const rows = g.normalizePastResults([
    { year: 2024, recruitmentNumber: 140, competitionRatio: '4.10', additionalAcceptanceRank: 145, convertedScore70Cut: '731.92', nubaek70Cut: 2.84 },
    { year: 2026, recruitmentNumber: 114, competitionRatio: '3.91', additionalAcceptanceRank: 97, convertedScore50Cut: '674.16', convertedScore70Cut: '670.66', nubaek50Cut: 2.65, nubaek70Cut: 3.28 },
    { year: 2025, recruitmentNumber: null, competitionRatio: null, additionalAcceptanceRank: null, nubaek70Cut: 3.04 },
  ]);
  assert.deepEqual(rows.map((r) => r.year), [2026, 2025, 2024]);
  assert.equal(Math.round(rows[0].realCompetition * 100) / 100, Math.round(((114 * 3.91) / (114 + 97)) * 100) / 100);
  assert.equal(rows[1].realCompetition, null);
  assert.equal(rows[0].pct50, 2.65);
  assert.equal(rows[2].cut70, 731.92);
});

test('전체 축은 제곱근 눈금 — 상위권이 왼쪽 끝에 몰리지 않는다', () => {
  const ax = g.FULL_AXIS;
  assert.equal(g.position(ax, 0), 0);
  assert.equal(g.position(ax, 100), 1);
  assert.ok(g.position(ax, 3) > 0.15, '상위 3% 가 축의 15% 이상 지점에 그려져야 한다');
  assert.ok(g.position(ax, 25) === 0.5);
});
