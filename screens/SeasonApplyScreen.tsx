import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Alert,
  StatusBar,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../lib/theme';
import AppHeader from '../components/AppHeader';
import AccountMenu from '../components/AccountMenu';
import AppFooter from '../components/AppFooter';
import AuthButton from '../components/AuthButton';
import BottomSheet from '../components/BottomSheet';
import Field from '../components/Field';
import ApplyStatsPanel from '../components/ApplyStatsPanel';
import CutSummary from '../components/CutSummary';
import SunungScoreCard from '../components/SunungScoreCard';
import GunOverviewEntry from '../components/GunOverviewEntry';
import PastResultsPanel from '../components/PastResultsPanel';
import TJungsiLockCard from '../components/TJungsiLockCard';
import type { GunOverviewPreselect } from './GunOverviewScreen';
import { useMockApplication } from '../lib/hooks/useMockApplication';
import { useAuthContext } from '../lib/contexts/AuthContext';
import { useSunungScore } from '../lib/contexts/SunungScoreContext';
import {
  GunType,
  IMaSusiApplication,
  IMaJungsiApplication,
  IMaStats,
  IMaSeason,
  MaSeasonType,
  ISusiSearchResult,
  IJungsiSearchResult,
  IMyJungsiScore,
  fetchMyJungsiScoreAPI,
  searchSusiTargetsAPI,
  searchJungsiTargetsAPI,
  searchGuestSusiTargetsAPI,
  searchGuestJungsiTargetsAPI,
  fetchGuestPreviewAPI,
} from '../lib/api/features/mock-application';
import { SEASON_LABELS } from '../lib/season-labels';
import { formatConvertedScore } from '../lib/sunung';
import { numberFrom } from '../lib/decimal';

const GUN_TYPES: GunType[] = ['가', '나', '다'];
const SUSI_SLOTS = [1, 2, 3, 4, 5, 6];

interface RouteParams {
  seasonId: number;
  title: string;
  seasonType: MaSeasonType;
}

type SearchResult = ISusiSearchResult | IJungsiSearchResult;

interface GuestPreview {
  badge: string;
  selected: SearchResult;
  score: number;
  stats: IMaStats;
  slotNo?: number;
  gunType?: GunType;
  /** 사용자가 점수를 직접 입력했는가 (false = 내 수능 성적으로 자동 계산된 환산점수) */
  manual: boolean;
  /** 정시: 50%컷 · 70%컷 · 위험도 (있을 때만) */
  minCut?: number | null;
  maxCut?: number | null;
  risk?: number | null;
}

/** 선택한 모집단위의 내 환산점수 조회 상태 (정시 시즌 · 로그인 회원) */
type AutoScoreState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'done'; score: IMyJungsiScore }
  | { phase: 'failed' };

const AUTO_IDLE: AutoScoreState = { phase: 'idle' };

/** 빈 슬롯 지원 입력 폼 상태 (검색 → 선택 → 제출) */
interface ApplyFormState {
  visible: boolean;
  slotNo?: number; // 수시
  gunType?: GunType; // 정시·모평
  keyword: string;
  results: SearchResult[];
  searching: boolean;
  selected: SearchResult | null;
  score: string; // 수시: 내신 등급 / 정시·모평: 환산점수
  /** 사용자가 점수 칸을 직접 고쳤는가 — 고쳤으면 자동으로 채운 값으로 덮지 않는다 */
  scoreTouched: boolean;
}

const EMPTY_FORM: ApplyFormState = {
  visible: false,
  keyword: '',
  results: [],
  searching: false,
  selected: null,
  score: '',
  scoreTouched: false,
};

/** 서버 숫자 칸 — 문자열·숫자·Hub 의 Decimal 객체({ s, e, d }) 모두 읽는다 */
const toNumber = (value: unknown) => numberFrom(value);

export default function SeasonApplyScreen({ season }: { season?: IMaSeason }) {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const { seasonId, title, seasonType } = (season ? {
    seasonId: season.id, title: `${season.year}학년도 ${SEASON_LABELS[season.seasonType]}`, seasonType: season.seasonType,
  } : route.params || {}) as RouteParams;
  const seasonLabel = SEASON_LABELS[seasonType] ?? '모의지원';
  const seasonYear = title?.match(/^(\d+)학년도/)?.[1];
  const isSusi = seasonType === 'SUSI';
  const isJungsi = seasonType === 'JUNGSI';
  const { isAuthenticated } = useAuthContext();
  const { rawInput, ensureCalculated, standing } = useSunungScore();
  const myPercentile = standing?.cumulativePercentile ?? null;
  // 접수 기간이 아니면 로그인 회원도 저장 없이 합격예측만 본다 (비회원 체험과 같은 방식)
  const previewMode = !isAuthenticated || (!!season && !season.isOpen);

  const {
    isLoading,
    error,
    myApplications,
    fetchMyApplications,
    submitSusiApplication,
    submitJungsiApplication,
    cancelApplication,
    fetchStats,
    clearError,
  } = useMockApplication();

  const [form, setForm] = useState<ApplyFormState>(EMPTY_FORM);
  const [statsBySlot, setStatsBySlot] = useState<Record<number, IMaStats>>({});
  const [statsLoadingId, setStatsLoadingId] = useState<number | null>(null);
  const [guestPreviews, setGuestPreviews] = useState<Record<string, GuestPreview>>({});
  const [previewing, setPreviewing] = useState(false);
  const [autoScore, setAutoScore] = useState<AutoScoreState>(AUTO_IDLE);
  /** 카드별 '연도별 입결' 펼침 */
  const [pastOpen, setPastOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setStatsBySlot({});
    setGuestPreviews({});
    setForm(EMPTY_FORM);
    if (seasonId && isAuthenticated) fetchMyApplications(seasonId);
  }, [seasonId, isAuthenticated, fetchMyApplications]);

  const applications = (myApplications?.applications || []) as (
    | IMaSusiApplication
    | IMaJungsiApplication
  )[];

  const findSusiApp = (slotNo: number) =>
    (applications as IMaSusiApplication[]).find((a) => a.slotNo === slotNo);
  const findJungsiApp = (gunType: GunType) =>
    (applications as IMaJungsiApplication[]).find((a) => a.gunType === gunType);

  // ── '가·나·다군 한눈에 보기'에서 고른 모집단위로 지원 시트를 연다 ──
  const preselect = route.params?.preselect as GunOverviewPreselect | undefined;
  useEffect(() => {
    if (!preselect) return;
    navigation.setParams({ preselect: undefined });
    if (!isJungsi) return;
    const { gunType, target } = preselect;
    if (!previewMode && findJungsiApp(gunType)) {
      Alert.alert(
        '이미 지원한 군',
        `${gunType}군에는 이미 모의지원했어요. 바꾸려면 ${gunType}군 지원을 먼저 취소해 주세요.`,
      );
      return;
    }
    setForm({ ...EMPTY_FORM, visible: true, gunType, selected: target });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselect]);

  const openGunOverview = (gun?: GunType) => navigation.navigate('GunOverview', { gun: gun ?? '가' });

  // ── 내 환산점수 자동 채움 (정시 · 로그인) ─────────────────
  // 대학을 고르면 T정시가 내 수능 성적(가채점 원점수 → 예상 성적)으로 계산해 둔 환산점수를 읽어 점수 칸에 채운다.
  const selectedId = form.selected?.id ?? null;
  useEffect(() => {
    if (!form.visible || selectedId == null || !isJungsi || !isAuthenticated) {
      setAutoScore(AUTO_IDLE);
      return;
    }
    let cancelled = false;
    setAutoScore({ phase: 'loading' });
    (async () => {
      try {
        let score = await fetchMyJungsiScoreAPI(seasonId, selectedId);
        // 성적은 있는데 환산점수가 없거나 옛 성적 기준이면, T정시에 계산을 맡긴 뒤 다시 읽는다
        if (score?.status === 'NOT_CALCULATED' || score?.status === 'STALE') {
          if (await ensureCalculated(true)) score = await fetchMyJungsiScoreAPI(seasonId, selectedId);
        }
        if (cancelled) return;
        // 형식이 맞지 않는 응답(상태가 없거나, READY 인데 점수가 없음)은 조회 실패로 본다
        if (!score?.status || (score.status === 'READY' && score.convertedScore == null)) {
          setAutoScore({ phase: 'failed' });
          return;
        }
        setAutoScore({ phase: 'done', score });
        if (score.status === 'READY' && score.convertedScore != null) {
          const text = formatConvertedScore(score.convertedScore);
          setForm((p) =>
            p.visible && p.selected?.id === selectedId && !p.scoreTouched ? { ...p, score: text } : p,
          );
        }
      } catch {
        // 조회가 안 되면 예전처럼 직접 입력한다
        if (!cancelled) setAutoScore({ phase: 'failed' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form.visible, selectedId, isJungsi, isAuthenticated, seasonId, ensureCalculated]);

  const auto = autoScore.phase === 'done' ? autoScore.score : null;
  /** 점수 칸의 값이 자동으로 채운 환산점수 그대로인가 */
  const usingAuto =
    !!auto && auto.status === 'READY' && auto.convertedScore != null && !form.scoreTouched;

  // ── 모집단위 검색 ──────────────────────────────────────
  const handleSearch = useCallback(async () => {
    const keyword = form.keyword.trim();
    if (keyword.length < 2) {
      Alert.alert('검색어 확인', '두 글자 이상 입력해주세요.');
      return;
    }
    setForm((p) => ({ ...p, searching: true, selected: null, results: [] }));
    try {
      const results = isSusi
        ? isAuthenticated
          ? await searchSusiTargetsAPI(keyword)
          : await searchGuestSusiTargetsAPI(keyword)
        : isAuthenticated
          ? await searchJungsiTargetsAPI(keyword, seasonId, form.gunType)
          : await searchGuestJungsiTargetsAPI(keyword, seasonId, form.gunType);
      setForm((p) => ({ ...p, results, searching: false }));
      if (results.length === 0) {
        Alert.alert('검색 결과 없음', '다른 검색어로 시도해주세요.');
      }
    } catch (e: any) {
      setForm((p) => ({ ...p, searching: false }));
      Alert.alert('검색 실패', e?.response?.data?.message || '잠시 후 다시 시도해주세요.');
    }
  }, [form.keyword, form.gunType, isSusi, isAuthenticated, seasonId]);

  // ── 지원 제출 ──────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    if (!form.selected) {
      Alert.alert('입력 확인', '검색 후 모집단위를 선택해주세요.');
      return;
    }
    const rawScore = form.score.trim();
    if (!rawScore) {
      Alert.alert(
        '점수 확인',
        isSusi
          ? '내 순위 산출을 위해 내신 등급을 입력해주세요.'
          : '내 순위 산출을 위해 환산점수를 입력해주세요.',
      );
      return;
    }
    const score = Number(rawScore);
    if (!Number.isFinite(score) || (isSusi ? score < 1 || score > 9 : score < 0)) {
      Alert.alert(
        '점수 확인',
        isSusi ? '내신 등급은 1 이상 9 이하로 입력해주세요.' : '환산점수는 0 이상의 숫자로 입력해주세요.',
      );
      return;
    }
    const selected = form.selected;
    // 자동으로 채운 점수를 그대로 쓰면, 화면에 반올림해 보인 값이 아니라 T정시가 계산한 값 그대로 보낸다
    const autoUsed = usingAuto ? auto : null;
    const finalScore = autoUsed?.convertedScore ?? score;
    const searched = 'gunType' in selected ? selected : null;
    const minCut = auto?.minCut ?? toNumber(searched?.minCut);
    const maxCut = auto?.maxCut ?? toNumber(searched?.maxCut);

    if (previewMode) {
      const badge = isSusi ? `${form.slotNo}번` : `${form.gunType}군`;
      const key = isSusi ? `slot-${form.slotNo}` : `gun-${form.gunType}`;
      setPreviewing(true);
      try {
        const stats = await fetchGuestPreviewAPI(
          seasonId,
          isSusi ? 'SUSI_RU' : 'JUNGSI_ADM',
          selected.id,
          finalScore,
        );
        setGuestPreviews((prev) => ({
          ...prev,
          [key]: {
            badge,
            selected,
            score: finalScore,
            stats,
            slotNo: form.slotNo,
            gunType: form.gunType,
            manual: !autoUsed,
            minCut,
            maxCut,
            risk: autoUsed?.riskScore ?? null,
          },
        }));
        setForm(EMPTY_FORM);
      } catch (e: any) {
        Alert.alert(
          '예측 실패',
          e?.response?.data?.message || '잠시 후 다시 시도해주세요.',
        );
      } finally {
        setPreviewing(false);
      }
      return;
    }

    let ok = false;
    if (isSusi && form.slotNo) {
      const created = await submitSusiApplication({
        seasonId,
        slotNo: form.slotNo,
        recruitmentUnitId: selected.id,
        universityName: selected.universityName ?? undefined,
        recruitmentName: selected.recruitmentName,
        admissionName: selected.admissionName || undefined,
        myGrade: score,
      });
      ok = !!created;
    } else if (!isSusi && form.gunType) {
      const created = await submitJungsiApplication({
        seasonId,
        gunType: form.gunType,
        regularAdmissionId: selected.id,
        universityName: selected.universityName ?? undefined,
        recruitmentName: selected.recruitmentName,
        admissionName: selected.admissionName || undefined,
        convertedScore: finalScore,
        // 지원 시점의 성적 근거를 스냅샷으로 남긴다 (자동 계산값이면 표점합·누백·위험도까지)
        ...(autoUsed
          ? {
              standardScoreSum: autoUsed.standardScoreSum ?? undefined,
              cumulativePercentile: autoUsed.cumulativePercentile ?? undefined,
              riskScore: autoUsed.riskScore ?? undefined,
            }
          : {}),
        minCut: minCut ?? undefined,
        maxCut: maxCut ?? undefined,
        scoreSnapshot: isJungsi
          ? {
              source: autoUsed ? 'TJUNGSI' : 'MANUAL',
              basis: autoUsed ? rawInput?.scoreSource ?? null : null,
              calculatedAt: autoUsed?.calculatedAt ?? null,
            }
          : undefined,
      });
      ok = !!created;
    }
    if (ok) setForm(EMPTY_FORM);
  }, [
    form,
    isSusi,
    isJungsi,
    previewMode,
    auto,
    usingAuto,
    rawInput?.scoreSource,
    seasonId,
    submitSusiApplication,
    submitJungsiApplication,
  ]);

  // ── 지원 취소 ──────────────────────────────────────────
  const handleCancel = useCallback(
    (app: IMaSusiApplication | IMaJungsiApplication) => {
      Alert.alert('모의지원 취소', `${app.universityName ?? '해당 모집단위'} 지원을 취소할까요?`, [
        { text: '아니오', style: 'cancel' },
        {
          text: '취소하기',
          style: 'destructive',
          onPress: () => cancelApplication(isSusi ? 'SUSI' : 'JUNGSI', app.id, seasonId),
        },
      ]);
    },
    [cancelApplication, isSusi, seasonId],
  );

  // ── 경쟁률 조회 ──────────────────────────────────────────
  const handleShowStats = useCallback(
    async (app: IMaSusiApplication | IMaJungsiApplication) => {
      const targetId = isSusi
        ? (app as IMaSusiApplication).recruitmentUnitId
        : (app as IMaJungsiApplication).regularAdmissionId;
      setStatsLoadingId(app.id);
      const stats = await fetchStats(seasonId, isSusi ? 'SUSI_RU' : 'JUNGSI_ADM', targetId);
      setStatsLoadingId(null);
      if (stats) {
        setStatsBySlot((prev) => ({ ...prev, [app.id]: stats }));
      }
    },
    [fetchStats, isSusi, seasonId],
  );

  const openForm = (target: { slotNo?: number; gunType?: GunType }) =>
    setForm({ ...EMPTY_FORM, visible: true, ...target });

  const formatScore = (score: number) =>
    isSusi ? `${score.toFixed(2)}등급` : `${score.toFixed(1)}점`;

  // ── 카드 공통 머리 (슬롯 표시 + 대학 + 모집단위) ─────────────
  const renderCardHead = (
    badge: string,
    university: string,
    recruitment: string | null,
    tags: string[],
    action: React.ReactNode,
  ) => (
    <View style={styles.cardHead}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{badge}</Text>
      </View>
      <View style={styles.cardHeadText}>
        <Text style={styles.university} numberOfLines={1}>
          {university}
        </Text>
        {!!recruitment && (
          <Text style={styles.recruitment} numberOfLines={2}>
            {recruitment}
          </Text>
        )}
        {tags.length > 0 && (
          <View style={styles.tags}>
            {tags.map((tag) => (
              <View key={tag} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
      {action}
    </View>
  );

  // ── 연도별 입결 펼치기 (정시) ───────────────────────────
  const renderPast = (key: string, admissionId: number, withLock = true) => {
    const open = !!pastOpen[key];
    return (
      <>
        <TouchableOpacity
          style={styles.pastToggle}
          onPress={() => setPastOpen((prev) => ({ ...prev, [key]: !prev[key] }))}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          hitSlop={6}
        >
          <Ionicons name="bar-chart-outline" size={14} color={theme.colors.bronzeDeep} />
          <Text style={styles.pastToggleText}>연도별 입결 {open ? '접기' : '보기'}</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={13} color={theme.colors.bronzeDeep} />
        </TouchableOpacity>
        {open && <PastResultsPanel admissionId={admissionId} myPercentile={myPercentile} />}
        {withLock && <TJungsiLockCard compact />}
      </>
    );
  };

  // ── 지원 완료 카드 ──────────────────────────────────────
  const renderFilledCard = (
    app: IMaSusiApplication | IMaJungsiApplication,
    badge: string,
  ) => {
    const stats = statsBySlot[app.id];
    const loadingStats = statsLoadingId === app.id;
    const risk = isSusi
      ? (app as IMaSusiApplication).riskLevel
      : (app as IMaJungsiApplication).riskScore;
    const myScore = isSusi
      ? toNumber((app as IMaSusiApplication).myGrade)
      : toNumber((app as IMaJungsiApplication).convertedScore);
    const dataYear = !isSusi ? (app as IMaJungsiApplication).targetDataYear : null;
    const tags = [
      ...(app.admissionName ? [app.admissionName] : []),
      ...(dataYear ? [`${dataYear}학년도 자료`] : []),
    ];
    const targetId = isSusi
      ? (app as IMaSusiApplication).recruitmentUnitId
      : (app as IMaJungsiApplication).regularAdmissionId;

    return (
      <View key={badge} style={styles.card}>
        {renderCardHead(
          badge,
          app.universityName ?? `모집단위 #${targetId}`,
          app.recruitmentName,
          tags,
          <TouchableOpacity
            onPress={() => handleCancel(app)}
            hitSlop={8}
            style={styles.cancelButton}
            accessibilityRole="button"
            accessibilityLabel={`${app.universityName ?? '해당 모집단위'} 지원 취소`}
          >
            <Text style={styles.cancelText}>취소</Text>
          </TouchableOpacity>,
        )}

        <View style={styles.cardFoot}>
          <View style={styles.figures}>
            <View>
              <Text style={styles.figureLabel}>{isSusi ? '내 내신' : '내 환산점수'}</Text>
              <Text style={styles.figureValue}>
                {myScore != null ? formatScore(myScore) : '미입력'}
              </Text>
            </View>
            {isSusi && risk != null && (
              <View>
                <Text style={styles.figureLabel}>위험도</Text>
                <Text style={styles.figureValue}>{risk > 0 ? `+${risk}` : risk}</Text>
              </View>
            )}
          </View>
          <TouchableOpacity
            style={styles.statsButton}
            onPress={() => handleShowStats(app)}
            disabled={loadingStats}
            accessibilityRole="button"
          >
            {loadingStats ? (
              <ActivityIndicator size="small" color={theme.colors.bronzeDeep} />
            ) : (
              <Ionicons
                name={stats ? 'refresh' : 'stats-chart'}
                size={14}
                color={theme.colors.bronzeDeep}
              />
            )}
            <Text style={styles.statsButtonText}>{stats ? '새로고침' : '실시간 경쟁률'}</Text>
          </TouchableOpacity>
        </View>

        {!isSusi && (
          <CutSummary
            minCut={toNumber((app as IMaJungsiApplication).minCut)}
            maxCut={toNumber((app as IMaJungsiApplication).maxCut)}
            risk={risk}
          />
        )}

        {stats && <ApplyStatsPanel stats={stats} isSusi={isSusi} myScore={myScore} />}

        {!isSusi && renderPast(`app-${app.id}`, targetId)}
      </View>
    );
  };

  // ── 빈 슬롯 ────────────────────────────────────────────
  const renderEmptyCard = (badge: string, caption: string, onPress: () => void) => (
    <Pressable
      key={badge}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${caption}, 대학 선택하기`}
      style={({ pressed }) => [styles.emptyCard, pressed && styles.emptyCardPressed]}
    >
      <View style={[styles.badge, styles.badgeEmpty]}>
        <Text style={[styles.badgeText, styles.badgeTextEmpty]}>{badge}</Text>
      </View>
      <View style={styles.cardHeadText}>
        <Text style={styles.emptyTitle}>{isSusi ? `${badge}번째 대학 선택` : `${badge}군 대학 선택`}</Text>
        <Text style={styles.emptyCaption}>{previewMode && isAuthenticated ? '접수 전에도 내 점수로 합격예측을 볼 수 있어요' : '관심 대학을 찾아 가능성을 확인하세요'}</Text>
      </View>
      <View style={styles.addCircle}>
        <Ionicons name="add" size={20} color={theme.colors.bronzeDeep} />
      </View>
    </Pressable>
  );

  // ── 비로그인 체험 결과 ──────────────────────────────────
  const renderGuestPreviewCard = (preview: GuestPreview, badge: string) => {
    const { selected, score, stats } = preview;
    const tags = [
      ...(selected.admissionName ? [selected.admissionName] : []),
      ...('dataYear' in selected ? [`${selected.dataYear}학년도 자료`] : []),
    ];
    const reopenForm = () =>
      setForm({
        ...EMPTY_FORM,
        visible: true,
        slotNo: preview.slotNo,
        gunType: preview.gunType,
        selected,
        score: String(score),
        // 자동 계산값이었다면 다시 열 때도 최신 환산점수로 채운다
        scoreTouched: preview.manual,
      });

    return (
      <View key={badge} style={styles.card}>
        {renderCardHead(
          badge,
          selected.universityName ?? '-',
          selected.recruitmentName,
          tags,
          <View style={styles.trialTag}>
            <Text style={styles.trialTagText}>체험</Text>
          </View>,
        )}

        <View style={styles.cardFoot}>
          <View style={styles.figures}>
            <View>
              <Text style={styles.figureLabel}>{isSusi ? '입력한 내신' : preview.manual ? '입력한 환산점수' : '내 환산점수'}</Text>
              <Text style={styles.figureValue}>{formatScore(score)}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.statsButton}
            onPress={reopenForm}
            accessibilityRole="button"
          >
            <Ionicons name="options-outline" size={14} color={theme.colors.bronzeDeep} />
            <Text style={styles.statsButtonText}>조건 바꿔 다시 예측</Text>
          </TouchableOpacity>
        </View>

        {!isSusi && <CutSummary minCut={preview.minCut} maxCut={preview.maxCut} risk={preview.risk} />}

        <ApplyStatsPanel stats={stats} isSusi={isSusi} myScore={score} preview />
        {!isSusi && renderPast(`preview-${badge}`, selected.id)}
        <Text style={styles.previewNotice}>체험 결과는 서버에 저장되지 않습니다.</Text>
      </View>
    );
  };

  // ── 점수 칸 위 안내: 내 환산점수 자동 채움 상태 ─────────────
  const goRawInput = () => {
    setForm(EMPTY_FORM);
    navigation.navigate('SunungRawInput');
  };
  const renderAutoScoreNote = () => {
    if (!isAuthenticated) {
      return (
        <Text style={styles.autoText} lineBreakStrategyIOS="hangul-word">
          로그인하고 수능 원점수를 입력하면 환산점수가 자동으로 채워져요.
        </Text>
      );
    }
    if (autoScore.phase === 'loading') {
      return (
        <View style={styles.autoRow}>
          <ActivityIndicator size="small" color={theme.colors.bronzeDeep} />
          <Text style={styles.autoText}>내 환산점수를 불러오는 중이에요</Text>
        </View>
      );
    }
    if (!auto) return null;
    const cuts = <CutSummary minCut={auto.minCut} maxCut={auto.maxCut} risk={usingAuto ? auto.riskScore : null} />;
    if (auto.status === 'READY') {
      return (
        <View>
          <Text style={styles.autoText} lineBreakStrategyIOS="hangul-word">
            {rawInput?.scoreSource === 'standard' ? '성적표 점수' : '가채점 원점수'}로 계산한 내 환산점수를 채웠어요.
          </Text>
          {cuts}
        </View>
      );
    }
    if (auto.status === 'NO_SCORE') {
      // 원점수는 저장했지만 예상 등급컷이 아직 반영되지 않은 경우와, 아예 입력 전인 경우
      const waiting = !!rawInput?.raw;
      return (
        <View>
          <View style={styles.autoBox}>
            <Text style={[styles.autoText, styles.autoBoxText]} lineBreakStrategyIOS="hangul-word">
              {waiting
                ? '원점수는 저장돼 있어요. 예상 등급컷이 반영되면 환산점수가 자동으로 채워집니다.'
                : '수능 원점수를 입력하면 환산점수가 자동으로 채워져요.'}
            </Text>
            {!waiting && (
              <TouchableOpacity onPress={goRawInput} hitSlop={8} accessibilityRole="button">
                <Text style={styles.changeText}>원점수 입력</Text>
              </TouchableOpacity>
            )}
          </View>
          {cuts}
        </View>
      );
    }
    return (
      <View>
        <Text style={styles.autoText} lineBreakStrategyIOS="hangul-word">
          {auto.status === 'NOT_COMPUTABLE'
            ? `이 모집단위는 내 성적으로 환산점수가 계산되지 않아요${auto.failureReason ? ` (${auto.failureReason})` : ''}. 직접 입력할 수 있어요.`
            : '환산점수를 아직 계산하지 못했어요. 잠시 후 다시 시도하거나 직접 입력해 주세요.'}
        </Text>
        {cuts}
      </View>
    );
  };

  // ── 슬롯 목록 ──────────────────────────────────────────
  const slotItems = isSusi
    ? SUSI_SLOTS.map((slotNo) => ({
        key: `slot-${slotNo}`,
        badge: String(slotNo),
        longBadge: `${slotNo}번`,
        caption: `${slotNo}번째 수시 지원`,
        target: { slotNo },
        app: isAuthenticated ? findSusiApp(slotNo) : undefined,
      }))
    : GUN_TYPES.map((gunType) => ({
        key: `gun-${gunType}`,
        badge: gunType,
        longBadge: `${gunType}군`,
        caption: `${gunType}군 지원`,
        target: { gunType },
        app: isAuthenticated ? findJungsiApp(gunType) : undefined,
      }));
  const isSlotFilled = (item: (typeof slotItems)[number]) =>
    !!item.app || (previewMode && !!guestPreviews[item.key]);
  const filledCount = slotItems.filter(isSlotFilled).length;
  const showSlots = !isAuthenticated || !!myApplications;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={theme.colors.paper} />
      <View style={[styles.topBar, { paddingTop: insets.top }]}>
        {season ? (
          <View style={styles.masthead}>
            <View style={styles.brandRow}>
              <Image source={require('../assets/brand-logo.png')} style={styles.brandLogo} resizeMode="contain" accessibilityLabel="T 모지 로고" />
              <Text style={styles.brandName}>T정시<Text style={styles.brandBy}>  by T스쿨</Text></Text>
            </View>
            <AccountMenu />
          </View>
        ) : (
          <AppHeader title={seasonLabel} subtitle={seasonYear ? `${seasonYear}학년도` : undefined} onBack={() => navigation.goBack()} right={<AccountMenu />} />
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.md }}
      >
        {/* 당겨도 위쪽이 비지 않도록 */}
        <View style={styles.overscroll} />

        <View style={styles.intro}>
          <View style={styles.editionRow}>
            <Text style={styles.edition}>{seasonYear ? `${seasonYear} ADMISSIONS` : 'ADMISSIONS PLANNER'}</Text>
            <View style={styles.editionLine} />
            <Text style={styles.freeLabel}>무료 모의지원</Text>
          </View>
          <Text style={styles.introTitle}>나의 점수, 다음 가능성.</Text>
          <Text style={styles.introDescription}>가·나·다군의 선택을 더 선명하게.</Text>
        </View>
        <View style={styles.hero}>
          <View style={styles.heroOrbit} pointerEvents="none" />
          <View style={styles.heroOrbitInner} pointerEvents="none" />
          <View style={styles.heroRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>{isAuthenticated ? '나의 모의지원' : '나의 모의지원 플랜'}</Text>
              <Text style={styles.heroCount}>
                {showSlots ? filledCount : '–'}<Text style={styles.heroTotal}> / {slotItems.length}</Text>
              </Text>
            </View>
            <View style={styles.heroAside}>
              <View style={styles.heroTrialChip}><View style={styles.liveDot} /><Text style={styles.heroTrialText}>{!isAuthenticated ? '로그인 없이 체험' : previewMode ? '접수 전 · 예측 체험' : '모의지원'}</Text></View>
              <Text style={styles.heroRule}>{isSusi ? '6개 지원 기회,\n나에게 맞는 대학을 찾아보세요.' : '가·나·다군에 한 곳씩,\n지원 전략을 완성하세요.'}</Text>
            </View>
          </View>
          <View style={styles.progress}>
            {slotItems.map((item) => {
              const filled = showSlots && isSlotFilled(item);
              return <View key={item.key} style={styles.progressItem}>
                <View style={[styles.progressBar, filled && styles.progressBarFilled]} />
                <Text style={[styles.progressLabel, filled && styles.progressLabelFilled]}>{item.longBadge} · {filled ? '선택 완료' : '미선택'}</Text>
              </View>;
            })}
          </View>
        </View>

        <View style={styles.content}>
          {isJungsi && (
            <SunungScoreCard
              onPressInput={() => navigation.navigate('SunungRawInput')}
              onPressLogin={() => navigation.navigate('Login')}
            />
          )}
          {isJungsi && <GunOverviewEntry onOpen={openGunOverview} myPercentile={myPercentile} />}
          {isJungsi && <TJungsiLockCard compact />}
          {!isAuthenticated && (
            <View style={styles.guestBanner}>
              <Ionicons name="eye-outline" size={18} color={theme.colors.bronzeDeep} />
              <View style={styles.guestBannerCopy}>
                <Text style={styles.guestBannerTitle}>로그인 없이 먼저 체험하세요</Text>
                <Text style={styles.guestBannerText} lineBreakStrategyIOS="hangul-word">
                  대학과 점수를 입력해보세요. 체험 결과는 저장되지 않아요.
                </Text>
              </View>
            </View>
          )}

          <View style={styles.listHeading}>
            <Text style={styles.listTitle}>나의 지원 리스트</Text>
            <Text style={styles.listCount}>{filledCount}개 선택</Text>
          </View>
          {season && !season.isOpen && isAuthenticated && (
            <Text style={styles.seasonNotice} lineBreakStrategyIOS="hangul-word">
              지금은 모의지원 접수 기간이 아니에요. 대학을 고르면 내 점수로 합격예측을 먼저 볼 수 있고, 예측 결과는 저장되지 않습니다.
            </Text>
          )}
          {error && (
            <TouchableOpacity style={styles.errorBox} onPress={clearError} accessibilityRole="button">
              <Ionicons name="alert-circle" size={18} color={theme.colors.negative} />
              <Text style={styles.errorText}>{error}</Text>
              <Ionicons name="close" size={16} color={theme.colors.negative} />
            </TouchableOpacity>
          )}

          {isAuthenticated && !myApplications && (isLoading || !error) ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.colors.bronzeDeep} />
              <Text style={styles.loadingText}>지원 현황을 불러오는 중</Text>
            </View>
          ) : isAuthenticated && !myApplications ? (
            <View style={styles.retryContainer}>
              <Ionicons name="cloud-offline-outline" size={28} color={theme.colors.textSubtle} />
              <Text style={styles.retryText} lineBreakStrategyIOS="hangul-word">
                지원 현황을 불러오지 못했습니다. 빈 슬롯으로 새 지원을 시작하지 말고 다시 시도해주세요.
              </Text>
              <AuthButton
                label="다시 불러오기"
                onPress={() => fetchMyApplications(seasonId)}
                style={styles.retryButton}
              />
            </View>
          ) : (
            slotItems.map((item) => {
              if (item.app) return renderFilledCard(item.app, item.badge);
              const preview = previewMode ? guestPreviews[item.key] : undefined;
              return preview
                ? renderGuestPreviewCard(preview, item.badge)
                : renderEmptyCard(item.badge, item.caption, () => openForm(item.target));
            })
          )}

          <AppFooter />
        </View>
      </ScrollView>

      {/* 모집단위 검색 및 지원 입력 시트 */}
      <BottomSheet
        visible={form.visible}
        onClose={() => setForm(EMPTY_FORM)}
        title={
          isSusi
            ? form.slotNo
              ? `${form.slotNo}번째 대학 지원`
              : seasonLabel
            : form.gunType
              ? `${form.gunType}군 지원`
              : seasonLabel
        }
        subtitle={previewMode ? `${seasonLabel} 합격예측 체험` : seasonLabel}
      >
        <View style={styles.formSteps}>
          <Text style={[styles.formStep, !form.selected && styles.formStepActive]}>01  대학 선택</Text>
          <Ionicons name="chevron-forward" size={14} color={theme.colors.textSubtle} />
          <Text style={[styles.formStep, !!form.selected && styles.formStepActive]}>02  점수 입력</Text>
        </View>
        {/* 1. 모집단위 */}
        {form.selected ? (
          <View>
            <Text style={styles.fieldLabel}>대학·모집단위</Text>
            <View style={styles.selectedBox}>
              <Ionicons name="checkmark-circle" size={22} color={theme.colors.bronzeDeep} />
              <View style={styles.cardHeadText}>
                <Text style={styles.resultUniversity} numberOfLines={1}>
                  {form.selected.universityName ?? '-'}
                </Text>
                <Text style={styles.resultDetail} numberOfLines={2}>
                  {form.selected.recruitmentName}
                  {form.selected.admissionName ? `  ${form.selected.admissionName}` : ''}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setForm((p) => ({ ...p, selected: null, score: '', scoreTouched: false }))}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text style={styles.changeText}>변경</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.searchBlock}>
            <Field
              label="대학·모집단위"
              placeholder="대학명 또는 모집단위명 (예: 연세대 경영)"
              value={form.keyword}
              onChangeText={(v) => setForm((p) => ({ ...p, keyword: v }))}
              onSubmitEditing={handleSearch}
              returnKeyType="search"
              autoCorrect={false}
              leading={<Ionicons name="search" size={18} color={theme.colors.textSubtle} />}
              trailing={
                <TouchableOpacity
                  style={styles.searchButton}
                  onPress={handleSearch}
                  disabled={form.searching}
                  accessibilityRole="button"
                  accessibilityLabel="검색"
                >
                  {form.searching ? (
                    <ActivityIndicator size="small" color={theme.colors.ivory} />
                  ) : (
                    <Text style={styles.searchButtonText}>검색</Text>
                  )}
                </TouchableOpacity>
              }
            />

            {isJungsi && (
              <TouchableOpacity
                style={styles.graphLink}
                onPress={() => {
                  const gun = form.gunType;
                  setForm(EMPTY_FORM);
                  openGunOverview(gun);
                }}
                accessibilityRole="button"
              >
                <Ionicons name="analytics-outline" size={16} color={theme.colors.bronzeDeep} />
                <Text style={styles.graphLinkText}>
                  {form.gunType ? `${form.gunType}군 대학을 ` : ''}작년 입결 그래프로 찾기
                </Text>
                <Ionicons name="chevron-forward" size={14} color={theme.colors.bronzeDeep} />
              </TouchableOpacity>
            )}

            {form.results.length > 0 && (
              <View style={styles.resultList}>
                <Text style={styles.resultCount}>검색 결과 {form.results.length}건</Text>
                <ScrollView style={styles.resultScroll} nestedScrollEnabled>
                  {form.results.map((r, index) => (
                    <Pressable
                      key={r.id}
                      style={({ pressed }) => [
                        styles.resultItem,
                        index > 0 && styles.resultItemDivider,
                        pressed && styles.resultItemPressed,
                      ]}
                      onPress={() => setForm((p) => ({ ...p, selected: r, score: '', scoreTouched: false }))}
                      accessibilityRole="button"
                    >
                      <Text style={styles.resultUniversity} numberOfLines={1}>
                        {r.universityName ?? '-'}
                      </Text>
                      <Text style={styles.resultDetail} numberOfLines={1}>
                        {r.recruitmentName}
                      </Text>
                      <View style={styles.tags}>
                        {!!r.admissionName && (
                          <View style={styles.tag}>
                            <Text style={styles.tagText}>{r.admissionName}</Text>
                          </View>
                        )}
                        {r.recruitmentNumber != null && (
                          <View style={styles.tag}>
                            <Text style={styles.tagText}>모집 {r.recruitmentNumber}명</Text>
                          </View>
                        )}
                        {'dataYear' in r && (
                          <View style={styles.tag}>
                            <Text style={styles.tagText}>{r.dataYear}학년도 자료</Text>
                          </View>
                        )}
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>
        )}

        {/* 2. 내 점수 */}
        {form.selected && isJungsi && renderAutoScoreNote()}
        {form.selected && isJungsi && renderPast(`form-${form.selected.id}`, form.selected.id, false)}
        {form.selected && <Field
          label={isSusi ? '내 내신 등급' : '내 환산점수'}
          placeholder={isSusi ? '1 ~ 9 사이 (예: 2.35)' : '예: 512.4'}
          keyboardType="decimal-pad"
          value={form.score}
          onChangeText={(v) => setForm((p) => ({ ...p, score: v, scoreTouched: true }))}
          hint={usingAuto
            ? '내 수능 성적으로 계산한 값이에요. 필요하면 직접 고칠 수 있어요.'
            : '순위·평균·분포는 지원자가 입력한 점수를 기준으로 계산됩니다.'}
          trailing={<Text style={styles.unitText}>{isSusi ? '등급' : '점'}</Text>}
        />}

        <AuthButton
          label={previewMode ? '합격예측 보기' : '모의지원 제출'}
          onPress={handleSubmit}
          loading={isLoading || previewing}
          disabled={!form.selected || !form.score.trim() || autoScore.phase === 'loading'}
        />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  pastToggle: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', minHeight: 30 },
  pastToggleText: { fontSize: 13, fontWeight: '700', color: theme.colors.bronzeDeep },
  graphLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 36 },
  graphLinkText: { fontSize: 13, fontWeight: '700', color: theme.colors.bronzeDeep },
  masthead: { paddingHorizontal: 20, minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  brandLogo: { width: 42, height: 48, marginLeft: -6, marginRight: 4 },
  brandName: { fontSize: 22, fontWeight: '800', letterSpacing: -0.8, color: theme.colors.text },
  brandBy: { fontSize: 11, fontWeight: '500', letterSpacing: 0, color: theme.colors.textMuted },
  intro: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 24 },
  editionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  edition: { fontSize: 10, letterSpacing: 2, fontWeight: '700', color: theme.colors.bronzeDeep },
  editionLine: { flex: 1, height: 1, backgroundColor: theme.colors.bronzeLine },
  freeLabel: { fontSize: 11, color: theme.colors.textMuted },
  introTitle: { fontSize: 28, letterSpacing: -1.1, lineHeight: 38, fontWeight: '800', color: theme.colors.text },
  introDescription: { marginTop: 6, fontSize: 14, lineHeight: 22, color: theme.colors.textMuted },
  heroAside: { flex: 1, alignItems: 'flex-end', gap: 14 },
  heroOrbit: { position: 'absolute', width: 240, height: 240, right: -60, top: -110, borderRadius: 120, borderWidth: 1, borderColor: 'rgba(210,180,135,0.18)' },
  heroOrbitInner: { position: 'absolute', width: 200, height: 200, right: -40, top: -90, borderRadius: 100, borderWidth: 1, borderColor: 'rgba(210,180,135,0.12)' },
  liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: theme.colors.bronze },
  listHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 2 },
  listTitle: { fontSize: 19, fontWeight: '700', letterSpacing: -0.5, color: theme.colors.text },
  listCount: { fontSize: 12, color: theme.colors.bronzeDeep, fontWeight: '600' },
  seasonNotice: { fontSize: 13, lineHeight: 20, color: theme.colors.textMuted },
  formSteps: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingBottom: 8 },
  formStep: { fontSize: 13, fontWeight: '600', color: theme.colors.textMuted },
  formStepActive: { color: theme.colors.bronzeDeep },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  autoText: { fontSize: 13, lineHeight: 20, color: theme.colors.textMuted },
  autoBox: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: theme.radii.md, borderWidth: 1, borderColor: theme.colors.bronzeLine, backgroundColor: theme.colors.bronzeTint },
  autoBoxText: { flex: 1, color: theme.colors.text },

  container: {
    flex: 1,
    backgroundColor: theme.colors.paper,
  },

  // 상단
  topBar: {
    backgroundColor: theme.colors.paper,
    zIndex: 1,
  },
  overscroll: {
    position: 'absolute',
    top: -1000,
    left: 0,
    right: 0,
    height: 1000,
    backgroundColor: theme.colors.ink,
  },
  hero: {
    backgroundColor: theme.colors.ink,
    marginHorizontal: 20,
    borderRadius: 24,
    overflow: 'hidden',
    padding: 24,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  heroKicker: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.ivoryMuted,
  },
  heroCount: {
    marginTop: 2,
    fontSize: 48,
    fontWeight: '800',
    letterSpacing: -1,
    color: theme.colors.ivory,
    ...theme.numeric,
  },
  heroTotal: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0,
    color: theme.colors.ivoryMuted,
  },
  heroRule: {
    marginBottom: 8,
    textAlign: 'right',
    fontSize: 12,
    lineHeight: 17,
    color: theme.colors.ivoryMuted,
  },
  heroTrialChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: theme.radii.pill,
    backgroundColor: 'rgba(184, 148, 106, 0.18)',
  },
  heroTrialText: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.colors.bronze,
  },
  progress: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 6,
  },
  progressItem: {
    flex: 1,
    gap: 6,
  },
  progressBar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(245, 239, 230, 0.14)',
  },
  progressBarFilled: {
    backgroundColor: theme.colors.bronze,
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.ivoryMuted,
  },
  progressLabelFilled: {
    color: theme.colors.bronze,
  },

  // 본문
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingTop: 16,
    gap: 12,
  },
  guestBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.bronzeTint,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
  },
  guestBannerCopy: {
    flex: 1,
  },
  guestBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.text,
  },
  guestBannerText: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 18,
    color: theme.colors.textMuted,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.negativeSoft,
  },
  errorText: {
    flex: 1,
    fontSize: theme.typography.small,
    lineHeight: 18,
    color: theme.colors.negative,
  },
  loadingContainer: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: theme.spacing.xxl,
  },
  loadingText: {
    fontSize: theme.typography.small,
    color: theme.colors.textMuted,
  },
  retryContainer: {
    alignItems: 'center',
    gap: 12,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    ...theme.shadow.card,
  },
  retryText: {
    textAlign: 'center',
    fontSize: theme.typography.small,
    lineHeight: 19,
    color: theme.colors.textMuted,
  },
  retryButton: {
    alignSelf: 'stretch',
    marginTop: theme.spacing.xs,
  },

  // 슬롯 카드
  card: {
    padding: 18,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    ...theme.shadow.card,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  cardHeadText: {
    flex: 1,
  },
  badge: {
    width: 40,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.ink,
  },
  badgeText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.bronze,
  },
  badgeEmpty: {
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
  },
  badgeTextEmpty: {
    color: theme.colors.bronzeDeep,
  },
  university: {
    marginTop: 1,
    fontSize: theme.typography.subheading,
    fontWeight: '800',
    letterSpacing: theme.tracking.heading,
    color: theme.colors.text,
  },
  recruitment: {
    marginTop: 3,
    fontSize: 14,
    lineHeight: 19,
    color: theme.colors.textMuted,
  },
  tags: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tag: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.line,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textMuted,
  },
  cancelButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.surfaceMuted,
  },
  cancelText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textMuted,
  },
  trialTag: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.bronzeTint,
  },
  trialTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.colors.bronzeDeep,
  },
  cardFoot: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  figures: {
    flexDirection: 'row',
    gap: 20,
  },
  figureLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSubtle,
  },
  figureValue: {
    marginTop: 2,
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.text,
    ...theme.numeric,
  },
  statsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: theme.radii.pill,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
    backgroundColor: theme.colors.bronzeTint,
  },
  statsButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.bronzeDeep,
  },
  previewNotice: {
    marginTop: 14,
    fontSize: 11,
    textAlign: 'center',
    color: theme.colors.textSubtle,
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
    backgroundColor: theme.colors.surface,
    minHeight: 102,
  },
  emptyCardPressed: {
    backgroundColor: theme.colors.bronzeTint,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
  emptyCaption: {
    marginTop: 5,
    fontSize: 12,
    lineHeight: 18,
    color: theme.colors.textMuted,
  },
  addCircle: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.bronzeTint,
  },

  // 검색·지원 시트
  fieldLabel: {
    marginBottom: 6,
    fontSize: theme.typography.small,
    fontWeight: '700',
    color: theme.colors.text,
  },
  searchBlock: {
    gap: 12,
  },
  searchButton: {
    height: 40,
    minWidth: 56,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.ink,
  },
  searchButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.ivory,
  },
  resultList: {
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.line,
    overflow: 'hidden',
  },
  resultCount: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textMuted,
    backgroundColor: theme.colors.surfaceMuted,
  },
  resultScroll: {
    maxHeight: 260,
  },
  resultItem: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  resultItemDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.line,
  },
  resultItemPressed: {
    backgroundColor: theme.colors.bronzeTint,
  },
  resultUniversity: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.text,
  },
  resultDetail: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: theme.colors.textMuted,
  },
  selectedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
    backgroundColor: theme.colors.bronzeTint,
  },
  changeText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.bronzeDeep,
  },
  unitText: {
    paddingRight: 10,
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textMuted,
  },
});
