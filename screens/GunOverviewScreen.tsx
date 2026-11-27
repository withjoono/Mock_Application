import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../lib/theme';
import AppHeader from '../components/AppHeader';
import AppFooter from '../components/AppFooter';
import SegmentedTabs from '../components/SegmentedTabs';
import PercentileTrack, { MY_LINE_COLOR, PercentileAxis } from '../components/PercentileTrack';
import PastResultsPanel from '../components/PastResultsPanel';
import TJungsiLockCard from '../components/TJungsiLockCard';
import { useAuthContext } from '../lib/contexts/AuthContext';
import { useSunungScore } from '../lib/contexts/SunungScoreContext';
import { fetchGunAdmissions } from '../lib/api/features/tjungsi';
import type { IJungsiSearchResult } from '../lib/api/features/mock-application';
import {
  Axis,
  CATEGORY_FILTERS,
  CategoryFilter,
  DEFAULT_FILTER,
  FIELD_FILTERS,
  FULL_AXIS,
  FieldFilter,
  GunAdmission,
  OVERVIEW_GUNS,
  OverviewFilter,
  OverviewGun,
  StandTone,
  UniversityGroup,
  axisFor,
  filterAdmissions,
  formatPct,
  formatScore,
  groupByUniversity,
  nearGroups,
  nearWindow,
  positive,
  regionsOf,
  standingAgainstLastYear,
} from '../lib/gun-overview';

/** 지원 화면으로 돌아가며 넘기는 값 — SeasonApplyScreen 이 이 모집단위로 지원 시트를 연다 */
export interface GunOverviewPreselect {
  gunType: OverviewGun;
  target: IJungsiSearchResult;
}

const LABEL_WIDTH = 118;

type LoadState =
  | { phase: 'loading' }
  | { phase: 'done'; list: GunAdmission[] }
  | { phase: 'failed' };

const TONE: Record<StandTone, { fg: string; bg: string }> = {
  positive: { fg: theme.colors.positive, bg: theme.colors.positiveSoft },
  caution: { fg: theme.colors.caution, bg: theme.colors.cautionSoft },
  negative: { fg: theme.colors.negative, bg: theme.colors.negativeSoft },
};

const toSearchResult = (a: GunAdmission): IJungsiSearchResult => ({
  id: a.id,
  dataYear: a.dataYear ?? new Date().getFullYear() + 1,
  universityName: a.universityName,
  recruitmentName: a.recruitmentName,
  admissionName: a.admissionName,
  gunType: a.gunType,
  recruitmentNumber: a.recruitmentNumber,
  minCut: a.cut50,
  maxCut: a.cut70,
});

/**
 * 가·나·다군 한눈에 보기 — T정시 군별 탐색 1단계와 같은 그림을 모바일로.
 * 대학마다 작년 합격자 50%~70%컷 누백을 막대로, 내 누백을 빨간 세로선으로 그린다.
 * 지난 입결만 쓴다. 예상 최초컷·추합컷과 대학별 유불리는 T정시 기능이라 보여주지 않는다.
 */
export default function GunOverviewScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuthContext();
  const { standing, rawInput } = useSunungScore();

  const initialGun: OverviewGun = OVERVIEW_GUNS.includes(route.params?.gun) ? route.params.gun : '가';
  const [gun, setGun] = useState<OverviewGun>(initialGun);
  const [loads, setLoads] = useState<Partial<Record<OverviewGun, LoadState>>>({});
  const [filter, setFilter] = useState<OverviewFilter>(DEFAULT_FILTER);
  const [manualText, setManualText] = useState('');
  const [mode, setMode] = useState<'near' | 'all'>('near');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [pastOpen, setPastOpen] = useState<Set<number>>(new Set());
  const [showNoData, setShowNoData] = useState(false);

  const myPercentile = standing?.cumulativePercentile ?? positive(manualText.replace(',', '.'));
  const usingManual = standing == null && myPercentile != null;

  const load = useCallback((target: OverviewGun, force = false) => {
    setLoads((prev) => ({ ...prev, [target]: { phase: 'loading' } }));
    fetchGunAdmissions(target, force)
      .then((list) => setLoads((prev) => ({ ...prev, [target]: { phase: 'done', list } })))
      .catch(() => setLoads((prev) => ({ ...prev, [target]: { phase: 'failed' } })));
  }, []);

  useEffect(() => {
    // 실패한 군은 '다시 불러오기' 버튼으로만 다시 받는다
    if (!loads[gun]) load(gun);
    setExpanded(new Set());
    setPastOpen(new Set());
    setShowNoData(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gun]);

  const state = loads[gun] ?? { phase: 'loading' as const };
  const list = state.phase === 'done' ? state.list : [];
  const regions = useMemo(() => regionsOf(list), [list]);
  const filtered = useMemo(() => filterAdmissions(list, filter), [list, filter]);
  const groups = useMemo(() => groupByUniversity(filtered), [filtered]);
  const ranged = useMemo(() => groups.filter((g) => g.lo != null && g.hi != null), [groups]);
  const noData = useMemo(() => groups.filter((g) => g.lo == null || g.hi == null), [groups]);
  const nearMode = mode === 'near' && myPercentile != null;
  const visible = useMemo(
    () => (nearMode ? nearGroups(ranged, myPercentile!) : ranged),
    [nearMode, ranged, myPercentile],
  );
  // 내 주변: 그 구간을 고른 간격으로 확대 / 전체: 0~100% 제곱근 눈금(상위권을 넓게)
  const axis = useMemo(
    () => (nearMode ? axisFor(visible, myPercentile, 4, nearWindow(myPercentile!)) : FULL_AXIS),
    [visible, myPercentile, nearMode],
  );
  const rows = nearMode || !showNoData ? visible : [...visible, ...noData];

  const toggle = useCallback((key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);
  const togglePast = useCallback((id: number) => {
    setPastOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const choose = useCallback(
    (a: GunAdmission) => {
      const preselect: GunOverviewPreselect = { gunType: a.gunType, target: toSearchResult(a) };
      navigation.popTo('Home', { preselect });
    },
    [navigation],
  );

  const setField = (field: FieldFilter) => setFilter((f) => ({ ...f, field }));
  const setCategory = (category: CategoryFilter) => setFilter((f) => ({ ...f, category }));
  const toggleRegion = (region: string | null) =>
    setFilter((f) => ({
      ...f,
      regions:
        region == null ? [] : f.regions.includes(region) ? f.regions.filter((r) => r !== region) : [...f.regions, region],
    }));

  // ── 머리 ─────────────────────────────────────────────
  const renderMyCard = () => {
    if (standing) {
      return (
        <View style={styles.myCard}>
          <View style={styles.myLine} />
          <View style={{ flex: 1 }}>
            <Text style={styles.myLabel}>
              내 누백 ({rawInput?.scoreSource === 'standard' ? '성적표' : '가채점'} 기준)
            </Text>
            <Text style={styles.myValue}>
              상위 {formatPct(standing.cumulativePercentile)}
              <Text style={styles.mySub}>  표점합 {Number(standing.standardScoreSum.toFixed(1))}</Text>
            </Text>
          </View>
        </View>
      );
    }
    return (
      <View style={styles.myCard}>
        <View style={styles.myLine} />
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={styles.myLabel} lineBreakStrategyIOS="hangul-word">
            {isAuthenticated
              ? '수능 원점수를 입력하면 내 누백이 빨간 선으로 표시돼요.'
              : '로그인하고 원점수를 넣으면 내 누백이 자동으로 표시돼요.'}
          </Text>
          <View style={styles.manualRow}>
            <Text style={styles.manualLabel}>누백 직접 넣기</Text>
            <View style={styles.manualBox}>
              <Text style={styles.manualUnit}>상위</Text>
              <TextInput
                value={manualText}
                onChangeText={setManualText}
                placeholder="예: 3.5"
                placeholderTextColor={theme.colors.textSubtle}
                keyboardType="decimal-pad"
                accessibilityLabel="내 누백 직접 입력"
                style={styles.manualInput}
                maxLength={6}
              />
              <Text style={styles.manualUnit}>%</Text>
            </View>
          </View>
          <Pressable
            onPress={() => navigation.navigate(isAuthenticated ? 'SunungRawInput' : 'Login')}
            accessibilityRole="button"
            hitSlop={6}
          >
            <Text style={styles.link}>{isAuthenticated ? '수능 원점수 입력하기 →' : '로그인하기 →'}</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  const chip = (label: string, active: boolean, onPress: () => void, key?: string) => (
    <Pressable
      key={key ?? label}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );

  const header = (
    <View style={styles.headerWrap}>
      <SegmentedTabs
        tabs={OVERVIEW_GUNS.map((g) => ({ key: g, label: `${g}군` }))}
        activeKey={gun}
        onChange={(key) => setGun(key as OverviewGun)}
      />
      {renderMyCard()}

      <View style={styles.filterBlock}>
        <View style={styles.chipRow}>
          {FIELD_FILTERS.map((f) => chip(f, filter.field === f, () => setField(f)))}
          <View style={styles.chipDivider} />
          {CATEGORY_FILTERS.map((c) => chip(`${c}전형`, filter.category === c, () => setCategory(c), c))}
        </View>
        {regions.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.regionRow}>
            {chip('전국', filter.regions.length === 0, () => toggleRegion(null))}
            {regions.map((r) => chip(r, filter.regions.includes(r), () => toggleRegion(r)))}
          </ScrollView>
        )}
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={theme.colors.textSubtle} />
          <TextInput
            value={filter.keyword}
            onChangeText={(keyword) => setFilter((f) => ({ ...f, keyword }))}
            placeholder="대학·학과 이름으로 찾기"
            placeholderTextColor={theme.colors.textSubtle}
            style={styles.searchInput}
            autoCorrect={false}
            accessibilityLabel="대학·학과 이름으로 찾기"
          />
          {!!filter.keyword && (
            <Pressable onPress={() => setFilter((f) => ({ ...f, keyword: '' }))} hitSlop={8} accessibilityLabel="검색어 지우기">
              <Ionicons name="close-circle" size={16} color={theme.colors.textSubtle} />
            </Pressable>
          )}
        </View>
      </View>

      {state.phase === 'done' && (
        <>
          <View style={styles.summaryRow}>
            <Text style={styles.summary}>
              {nearMode ? '내 위치 주변 ' : ''}
              <Text style={styles.summaryStrong}>{visible.length}</Text>개 대학
              {nearMode && myPercentile != null
                ? ` · 상위 ${formatPct(nearWindow(myPercentile)[0], 1)}~${formatPct(nearWindow(myPercentile)[1], 1)}`
                : ` · 모집단위 ${filtered.length}개`}
            </Text>
            {myPercentile != null && (
              <View style={styles.modeRow}>
                {chip('내 주변', mode === 'near', () => setMode('near'))}
                {chip('전체 대학', mode === 'all', () => setMode('all'))}
              </View>
            )}
          </View>
          <View style={styles.legendRow}>
            <View style={styles.legendBar} />
            <Text style={styles.legendText}>작년 합격자 50~70%컷 누백</Text>
            {myPercentile != null && (
              <>
                <View style={styles.legendLine} />
                <Text style={styles.legendText}>내 누백{usingManual ? '(직접 입력)' : ''}</Text>
              </>
            )}
          </View>
          {visible.length > 0 && (
            <View style={styles.axisRow}>
              <Text style={[styles.axisHint, { width: LABEL_WIDTH }]}>
                {axis.scale === 'sqrt' ? '← 상위 · 위쪽을 넓게' : '← 상위 · 누백'}
              </Text>
              <PercentileAxis axis={axis} style={{ flex: 1 }} />
            </View>
          )}
        </>
      )}
    </View>
  );

  const footer = (
    <View style={styles.footerWrap}>
      {state.phase === 'done' && !nearMode && noData.length > 0 && (
        <Pressable onPress={() => setShowNoData((v) => !v)} style={styles.moreButton} accessibilityRole="button">
          <Text style={styles.moreText}>
            {showNoData ? '작년 입결 없는 대학 접기' : `작년 입결이 없는 대학 ${noData.length}곳 더 보기`}
          </Text>
          <Ionicons name={showNoData ? 'chevron-up' : 'chevron-down'} size={14} color={theme.colors.bronzeDeep} />
        </Pressable>
      )}
      {state.phase === 'done' && nearMode && (
        <Pressable onPress={() => setMode('all')} style={styles.moreButton} accessibilityRole="button">
          <Text style={styles.moreText}>전체 {ranged.length}개 대학 모두 보기</Text>
          <Ionicons name="chevron-down" size={14} color={theme.colors.bronzeDeep} />
        </Pressable>
      )}
      <TJungsiLockCard />
      <Text style={styles.source} lineBreakStrategyIOS="hangul-word">
        막대는 작년 등록자 50%컷~70%컷을 누백으로 옮긴 범위예요(대학 발표 입결 기준). 누백은 작을수록 상위입니다.
        같은 대학 안에서도 학과마다 다르니 대학을 눌러 학과별로 확인하세요.
      </Text>
      <AppFooter />
    </View>
  );

  const empty =
    state.phase === 'loading' ? (
      <View style={styles.stateBox}>
        <ActivityIndicator color={theme.colors.bronzeDeep} />
        <Text style={styles.stateText}>{gun}군 모집단위를 불러오는 중이에요</Text>
        <Text style={styles.stateSub}>처음 한 번만 조금 걸려요</Text>
      </View>
    ) : state.phase === 'failed' ? (
      <View style={styles.stateBox}>
        <Ionicons name="cloud-offline-outline" size={26} color={theme.colors.textSubtle} />
        <Text style={styles.stateText}>모집단위를 불러오지 못했어요</Text>
        <Pressable onPress={() => load(gun, true)} style={styles.retryButton} accessibilityRole="button">
          <Text style={styles.retryText}>다시 불러오기</Text>
        </Pressable>
      </View>
    ) : (
      <View style={styles.stateBox}>
        <Text style={styles.stateText}>
          {nearMode ? '내 누백 주변에 보이는 대학이 없어요' : '조건에 맞는 대학이 없어요'}
        </Text>
        <Text style={styles.stateSub}>
          {nearMode ? '전체 보기로 바꾸거나 지역·계열 조건을 바꿔 보세요.' : '지역·계열·전형 조건을 바꿔 보세요.'}
        </Text>
      </View>
    );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={theme.colors.paper} />
      <View style={{ paddingTop: insets.top, backgroundColor: theme.colors.paper }}>
        <AppHeader
          title="가·나·다군 한눈에"
          subtitle="작년 입결 기준"
          onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
        />
      </View>
      <FlatList
        data={state.phase === 'done' ? rows : []}
        keyExtractor={(g) => g.key}
        renderItem={({ item }) => (
          <GroupRow
            group={item}
            axis={axis}
            myPercentile={myPercentile}
            expanded={expanded.has(item.key)}
            pastOpen={pastOpen}
            onToggle={toggle}
            onTogglePast={togglePast}
            onChoose={choose}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.md }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={24}
        windowSize={9}
        extraData={[expanded, pastOpen, axis, myPercentile]}
      />
    </View>
  );
}

// ── 대학 한 줄 ─────────────────────────────────────────────

interface GroupRowProps {
  group: UniversityGroup;
  axis: Axis;
  myPercentile: number | null;
  expanded: boolean;
  pastOpen: Set<number>;
  onToggle: (key: string) => void;
  onTogglePast: (id: number) => void;
  onChoose: (a: GunAdmission) => void;
}

const GroupRow = memo(function GroupRow({
  group,
  axis,
  myPercentile,
  expanded,
  pastOpen,
  onToggle,
  onTogglePast,
  onChoose,
}: GroupRowProps) {
  const hasRange = group.lo != null && group.hi != null;
  const inside = myPercentile != null && hasRange && myPercentile >= group.lo! - 0.0001 && myPercentile <= group.hi! + 0.0001;
  return (
    <View style={[styles.groupWrap, expanded && styles.groupWrapOpen]}>
      <Pressable
        onPress={() => onToggle(group.key)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${group.universityName} ${group.field}, 작년 누백 ${formatPct(group.lo)}에서 ${formatPct(group.hi)}`}
        style={({ pressed }) => [styles.groupRow, pressed && styles.groupRowPressed]}
      >
        <View style={styles.groupLabel}>
          <Text style={[styles.groupName, inside && styles.groupNameInside]} numberOfLines={1}>
            {group.universityName}
          </Text>
          <Text style={styles.groupMeta} numberOfLines={1}>
            {group.region} · {group.field} · 학과{' '}
            {group.totalUnits != null ? `${group.units.length}/${group.totalUnits}` : group.units.length}
          </Text>
          <Text style={styles.groupRange} numberOfLines={1}>
            {!hasRange
              ? '작년 입결 없음'
              : formatPct(group.lo, 1) === formatPct(group.hi, 1)
                ? formatPct(group.lo, 1)
                : `${formatPct(group.lo, 1)}~${formatPct(group.hi, 1)}`}
          </Text>
        </View>
        {hasRange ? (
          <PercentileTrack
            axis={axis}
            lo={group.lo}
            hi={group.hi}
            marker={myPercentile}
            emphasize={inside}
            style={styles.groupTrack}
          />
        ) : (
          <View style={[styles.groupTrack, styles.noTrack]}>
            <Text style={styles.noTrackText}>—</Text>
          </View>
        )}
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={14}
          color={theme.colors.textSubtle}
          style={styles.groupChevron}
        />
      </Pressable>
      {expanded && (
        <View style={styles.units}>
          {group.units.map((a) => (
            <UnitCard
              key={a.id}
              a={a}
              myPercentile={myPercentile}
              pastOpen={pastOpen.has(a.id)}
              onTogglePast={onTogglePast}
              onChoose={onChoose}
            />
          ))}
          {group.totalUnits != null && group.totalUnits > group.units.length && (
            <Text style={styles.moreUnits} lineBreakStrategyIOS="hangul-word">
              내 누백 주변 학과만 보여요. 이 대학의 나머지 {group.totalUnits - group.units.length}개 학과는 '전체 대학'에서 볼 수 있어요.
            </Text>
          )}
          <TJungsiLockCard compact />
        </View>
      )}
    </View>
  );
});

function UnitCard({
  a,
  myPercentile,
  pastOpen,
  onTogglePast,
  onChoose,
}: {
  a: GunAdmission;
  myPercentile: number | null;
  pastOpen: boolean;
  onTogglePast: (id: number) => void;
  onChoose: (a: GunAdmission) => void;
}) {
  const stand = standingAgainstLastYear(a, myPercentile);
  return (
    <View style={styles.unit}>
      <View style={styles.unitHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.unitName} numberOfLines={2}>
            {a.recruitmentName}
          </Text>
          <Text style={styles.unitMeta} numberOfLines={1}>
            {a.admissionName}
            {a.recruitmentNumber != null ? ` · 모집 ${a.recruitmentNumber}명` : ''}
            {a.recruitmentNumber === 0 ? ' (수시 이월)' : ''}
          </Text>
        </View>
        {stand && (
          <View style={[styles.standChip, { backgroundColor: TONE[stand.tone].bg }]}>
            <Text style={[styles.standText, { color: TONE[stand.tone].fg }]}>{stand.label}</Text>
          </View>
        )}
      </View>
      <View style={styles.unitFigures}>
        <View style={styles.figure}>
          <Text style={styles.figureLabel}>작년 누백 50% · 70%</Text>
          <Text style={styles.figureValue}>
            {formatPct(a.pct50)} · {formatPct(a.pct70)}
          </Text>
        </View>
        <View style={styles.figure}>
          <Text style={styles.figureLabel}>작년 환산컷 50% · 70%</Text>
          <Text style={styles.figureValue}>
            {formatScore(a.cut50)} · {formatScore(a.cut70)}
          </Text>
        </View>
      </View>
      <View style={styles.unitActions}>
        <Pressable
          onPress={() => onTogglePast(a.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded: pastOpen }}
          hitSlop={6}
          style={styles.unitLink}
        >
          <Ionicons name="bar-chart-outline" size={14} color={theme.colors.bronzeDeep} />
          <Text style={styles.unitLinkText}>연도별 입결</Text>
          <Ionicons name={pastOpen ? 'chevron-up' : 'chevron-down'} size={13} color={theme.colors.bronzeDeep} />
        </Pressable>
        <Pressable
          onPress={() => onChoose(a)}
          accessibilityRole="button"
          accessibilityLabel={`${a.universityName} ${a.recruitmentName}로 ${a.gunType}군 모의지원`}
          style={({ pressed }) => [styles.chooseButton, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.chooseText}>{a.gunType}군에 담기</Text>
          <Ionicons name="arrow-forward" size={13} color={theme.colors.ivory} />
        </Pressable>
      </View>
      {pastOpen && <PastResultsPanel admissionId={a.id} myPercentile={myPercentile} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.paper,
  },
  headerWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 14,
  },
  myCard: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
  },
  myLine: {
    width: 3,
    borderRadius: 2,
    backgroundColor: MY_LINE_COLOR,
  },
  myLabel: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
    color: theme.colors.textMuted,
  },
  myValue: {
    marginTop: 2,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: theme.colors.text,
    ...theme.numeric,
  },
  mySub: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textMuted,
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  manualLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.text,
  },
  manualBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: theme.colors.surfaceMuted,
  },
  manualUnit: {
    fontSize: 13,
    color: theme.colors.textMuted,
  },
  manualInput: {
    width: 64,
    paddingVertical: 6,
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
  link: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.bronzeDeep,
  },
  filterBlock: {
    gap: 10,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  chipDivider: {
    width: 1,
    height: 18,
    marginHorizontal: 2,
    backgroundColor: theme.colors.line,
  },
  regionRow: {
    gap: 6,
    paddingRight: 8,
  },
  chip: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: theme.radii.pill,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: theme.colors.surface,
  },
  chipActive: {
    backgroundColor: theme.colors.ink,
    borderColor: theme.colors.ink,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.text,
  },
  chipTextActive: {
    color: theme.colors.ivory,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: theme.colors.surface,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    fontSize: 14,
    color: theme.colors.text,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  summary: {
    fontSize: 13,
    color: theme.colors.textMuted,
  },
  summaryStrong: {
    fontWeight: '800',
    color: theme.colors.text,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -4,
  },
  legendBar: {
    width: 16,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D9C7AE',
  },
  legendLine: {
    marginLeft: 8,
    width: 2,
    height: 12,
    backgroundColor: MY_LINE_COLOR,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSubtle,
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 28,
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.line,
  },
  axisHint: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.textSubtle,
  },
  groupWrap: {
    marginHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.line,
  },
  groupWrapOpen: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderBottomWidth: 0,
    marginVertical: 6,
    ...theme.shadow.card,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 56,
  },
  groupRowPressed: {
    backgroundColor: theme.colors.bronzeTint,
  },
  groupLabel: {
    width: LABEL_WIDTH,
    paddingVertical: 7,
    paddingRight: 8,
    justifyContent: 'center',
  },
  groupName: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: theme.colors.text,
  },
  groupNameInside: {
    color: theme.colors.bronzeDeep,
  },
  groupMeta: {
    marginTop: 1,
    fontSize: 11,
    color: theme.colors.textSubtle,
  },
  groupRange: {
    marginTop: 1,
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textMuted,
    ...theme.numeric,
  },
  groupTrack: {
    flex: 1,
  },
  noTrack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  noTrackText: {
    color: theme.colors.textSubtle,
  },
  groupChevron: {
    width: 28,
    textAlign: 'center',
    alignSelf: 'center',
  },
  units: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  unit: {
    padding: 12,
    gap: 10,
    borderRadius: 12,
    backgroundColor: theme.colors.paper,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.line,
  },
  unitHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  unitName: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.text,
  },
  unitMeta: {
    marginTop: 2,
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  standChip: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: theme.radii.pill,
  },
  standText: {
    fontSize: 11,
    fontWeight: '800',
  },
  unitFigures: {
    flexDirection: 'row',
    gap: 16,
  },
  figure: {
    flex: 1,
  },
  figureLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.textSubtle,
  },
  figureValue: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.text,
    ...theme.numeric,
  },
  unitActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  unitLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
  },
  unitLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.bronzeDeep,
  },
  chooseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.ink,
  },
  chooseText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.ivory,
  },
  moreUnits: {
    fontSize: 11,
    lineHeight: 16,
    color: theme.colors.textSubtle,
  },
  footerWrap: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 14,
  },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
  },
  moreText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.bronzeDeep,
  },
  source: {
    fontSize: 11,
    lineHeight: 17,
    color: theme.colors.textSubtle,
  },
  stateBox: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  stateText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.text,
    textAlign: 'center',
  },
  stateSub: {
    fontSize: 12,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 6,
    paddingHorizontal: 16,
    minHeight: 38,
    justifyContent: 'center',
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.ink,
  },
  retryText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.ivory,
  },
});
