import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../lib/theme';
import AppHeader from '../components/AppHeader';
import AuthButton from '../components/AuthButton';
import Field from '../components/Field';
import { useAuthContext } from '../lib/contexts/AuthContext';
import { useSunungScore } from '../lib/contexts/SunungScoreContext';
import type { ISunungRawInputResponse } from '../lib/api/features/sunung';
import {
  EMPTY_RAW_FORM,
  ENGLISH_MAX,
  FIFTY_POINT_MAX,
  KOREAN_COMMON_MAX,
  KOREAN_ELECTIVES,
  KOREAN_SELECT_MAX,
  MATH_COMMON_MAX,
  MATH_ELECTIVES,
  MATH_SELECT_MAX,
  RESEARCH_SUBJECTS,
  RESEARCH_TYPES,
  RESEARCH_TYPE_LABEL,
  RawFormState,
  ResearchType,
  SCORE_RELEASE_LABEL,
  SECOND_FOREIGN_SUBJECTS,
  SunungSubject,
  editLimitMessage,
  englishGradeFromRaw,
  intIn,
  isSameRawForm,
  koreanHistoryGradeFromRaw,
  rawFormFromSaved,
  researchTypeOfCode,
  secondForeignGradeFromRaw,
  validateRawForm,
} from '../lib/sunung';

type Notice = { tone: 'error' | 'success' | 'info'; text: string };

/**
 * 수능 원점수(가채점) 입력 — 성적 발표 전.
 *
 * T정시 웹의 원점수 입력 화면과 같은 항목·같은 규칙이다(`lib/sunung.ts`).
 * 국어·수학은 공통·선택 원점수를 따로 받는다 — 같은 총점이라도 나눔에 따라 예상 표준점수가 달라진다.
 * 저장하면 T정시 서버가 매칭표로 예상 표준점수·등급·백분위를 만들고, 이어서 대학별 환산점수를 계산한다.
 */
export default function SunungRawInputScreen() {
  const navigation = useNavigation<any>();
  const { isAuthenticated, isLoading: authLoading } = useAuthContext();
  const { rawInput, editStatus, status, error: loadError, calcStatus, refresh, save } = useSunungScore();

  const [form, setForm] = useState<RawFormState>(EMPTY_RAW_FORM);
  const [saved, setSaved] = useState<RawFormState | null>(null);
  const [type1, setType1] = useState<ResearchType>('science');
  const [type2, setType2] = useState<ResearchType>('science');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  // 서버에 저장된 원점수로 폼을 채운다. 저장분이 실제로 바뀌었을 때만(입력 중인 값을 덮지 않게)
  const savedRaw = rawInput?.raw ?? null;
  const savedStamp = savedRaw ? `${savedRaw.updatedAt ?? ''}|${JSON.stringify(rawFormFromSaved(savedRaw))}` : '';
  useEffect(() => {
    if (!savedRaw) return;
    const next = rawFormFromSaved(savedRaw);
    setForm(next);
    setSaved(next);
    setType1(researchTypeOfCode(next.research1Code) ?? 'science');
    setType2(
      researchTypeOfCode(next.research2Code) ?? researchTypeOfCode(next.research1Code) ?? 'science',
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedStamp]);

  const set = (key: keyof RawFormState) => (value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setNotice(null);
  };
  const setDigits = (key: keyof RawFormState) => (value: string) =>
    set(key)(value.replace(/[^0-9]/g, '').slice(0, 3));

  const dirty = !isSameRawForm(form, saved);
  const unavailable = rawInput != null && rawInput.available === false;
  // 예전에 총점만 저장한 경우 — 공통·선택을 나눠 다시 받아야 매칭표로 계산된다
  const needsSplit = !!savedRaw && (savedRaw.koreanCommonRaw == null || savedRaw.mathCommonRaw == null);
  // 서버가 세는 수정 횟수(학생·보호자 합산) — 가채점은 첫 입력 + 수정 1회
  const serverCounts = !!editStatus?.enforced;
  const rawCounts = editStatus?.raw ?? { used: 0, left: 0 };
  const noEditsLeft = serverCounts && rawCounts.left <= 0;

  const onSubmit = async () => {
    if (saving) return;
    const { body, error } = validateRawForm(form);
    if (error || !body) {
      setNotice({ tone: 'error', text: error ?? '입력값을 확인해 주세요.' });
      return;
    }
    if (!dirty) {
      setNotice({ tone: 'info', text: '변경된 사항이 없습니다.' });
      return;
    }
    if (noEditsLeft) {
      setNotice({
        tone: 'error',
        text: '원점수 수정 횟수를 모두 사용했습니다. 학생과 학부모가 합쳐 한 번 고칠 수 있습니다.',
      });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const next = await save(body);
      setNotice({
        tone: 'success',
        text: next.estimate?.complete
          ? '원점수를 저장했습니다. 예상 성적으로 대학별 환산점수를 계산해요.'
          : '원점수를 저장했습니다.',
      });
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
    } catch (e: any) {
      const message = e?.response?.data?.message;
      setNotice({
        tone: 'error',
        text:
          typeof message === 'string' && message
            ? message
            : '원점수 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.',
      });
    } finally {
      setSaving(false);
    }
  };

  const english = intIn(form.englishRaw, ENGLISH_MAX);
  const history = intIn(form.koreanHistoryRaw, FIFTY_POINT_MAX);
  const foreign = intIn(form.secondForeignRaw, FIFTY_POINT_MAX);

  const body = () => {
    if (authLoading) return <Centered text="불러오는 중" />;
    if (!isAuthenticated) {
      return (
        <View style={styles.panel}>
          <Ionicons name="lock-closed-outline" size={24} color={theme.colors.bronzeDeep} />
          <Text style={styles.panelTitle}>로그인 후 입력할 수 있어요</Text>
          <Text style={styles.panelText} lineBreakStrategyIOS="hangul-word">
            원점수와 예상 성적은 T스쿨 계정에 안전하게 저장돼요. T정시에서 입력한 성적이 있으면 그대로 이어서 씁니다.
          </Text>
          <AuthButton label="로그인" onPress={() => navigation.navigate('Login')} style={styles.panelButton} />
        </View>
      );
    }
    if (!rawInput && status === 'error') {
      return (
        <View style={styles.panel}>
          <Ionicons name="cloud-offline-outline" size={24} color={theme.colors.textSubtle} />
          <Text style={styles.panelTitle}>성적을 불러오지 못했어요</Text>
          <Text style={styles.panelText}>{loadError ?? '네트워크를 확인하고 다시 시도해 주세요.'}</Text>
          <AuthButton label="다시 불러오기" onPress={() => void refresh()} style={styles.panelButton} />
        </View>
      );
    }
    if (!rawInput) return <Centered text="성적을 불러오는 중" />;

    return (
      <>
        {rawInput.scoreSource === 'standard' && (
          <Banner tone="info">
            성적표 점수가 이미 입력돼 있어요. 원점수를 다시 저장하면 가채점 예상 성적이 기준으로 바뀝니다.
          </Banner>
        )}
        {needsSplit && (
          <Banner tone="caution">
            국어·수학 원점수를 공통과 선택으로 나눠 다시 입력해 주세요. 같은 총점이라도 나눔에 따라 예상 표준점수가
            달라집니다.
          </Banner>
        )}
        {unavailable && (
          <Banner tone="caution">원점수 저장을 준비하고 있습니다. 잠시 후 다시 들어와 주세요.</Banner>
        )}

        <Section title="국어">
          <ChipRow
            prefix="국어"
            subjects={KOREAN_ELECTIVES}
            value={form.koreanElective}
            onChange={set('koreanElective')}
          />
          <SplitFields
            prefix="국어"
            common={form.koreanCommon}
            select={form.koreanSelect}
            commonMax={KOREAN_COMMON_MAX}
            selectMax={KOREAN_SELECT_MAX}
            onCommon={setDigits('koreanCommon')}
            onSelect={setDigits('koreanSelect')}
          />
        </Section>

        <Section title="수학">
          <ChipRow
            prefix="수학"
            subjects={MATH_ELECTIVES}
            value={form.mathElective}
            onChange={set('mathElective')}
          />
          <SplitFields
            prefix="수학"
            common={form.mathCommon}
            select={form.mathSelect}
            commonMax={MATH_COMMON_MAX}
            selectMax={MATH_SELECT_MAX}
            onCommon={setDigits('mathCommon')}
            onSelect={setDigits('mathSelect')}
          />
        </Section>

        <Section title="영어">
          <RawField
            label="영어 원점수"
            max={ENGLISH_MAX}
            value={form.englishRaw}
            onChange={setDigits('englishRaw')}
            grade={english != null ? englishGradeFromRaw(english) : null}
          />
        </Section>

        <Section title="한국사">
          <RawField
            label="한국사 원점수"
            max={FIFTY_POINT_MAX}
            value={form.koreanHistoryRaw}
            onChange={setDigits('koreanHistoryRaw')}
            grade={history != null ? koreanHistoryGradeFromRaw(history) : null}
          />
        </Section>

        <Section title="탐구 1">
          <ResearchPicker
            prefix="탐구 1"
            type={type1}
            setType={setType1}
            value={form.research1Code}
            onChange={set('research1Code')}
          />
          <RawField
            label="탐구 1 원점수"
            max={FIFTY_POINT_MAX}
            value={form.research1Raw}
            onChange={setDigits('research1Raw')}
          />
        </Section>

        <Section title="탐구 2">
          <ResearchPicker
            prefix="탐구 2"
            type={type2}
            setType={setType2}
            value={form.research2Code}
            onChange={set('research2Code')}
            allowNone
          />
          {!!form.research2Code && (
            <RawField
              label="탐구 2 원점수"
              max={FIFTY_POINT_MAX}
              value={form.research2Raw}
              onChange={setDigits('research2Raw')}
            />
          )}
        </Section>

        <Section title="제2외국어/한문">
          <View style={styles.chips}>
            <Chip
              label="선택 안 함"
              a11y="제2외국어/한문 선택 안 함"
              selected={form.secondForeignCode === ''}
              onPress={() => set('secondForeignCode')('')}
            />
            {SECOND_FOREIGN_SUBJECTS.map((subject) => (
              <Chip
                key={subject.code}
                label={subject.label}
                a11y={`제2외국어/한문 ${subject.label}`}
                selected={form.secondForeignCode === subject.code}
                onPress={() => set('secondForeignCode')(subject.code)}
              />
            ))}
          </View>
          {!!form.secondForeignCode && (
            <RawField
              label="제2외국어/한문 원점수"
              max={FIFTY_POINT_MAX}
              value={form.secondForeignRaw}
              onChange={setDigits('secondForeignRaw')}
              grade={foreign != null ? secondForeignGradeFromRaw(foreign) : null}
            />
          )}
        </Section>

        <View style={styles.submit}>
          {serverCounts && (
            <Text style={styles.limit} lineBreakStrategyIOS="hangul-word">
              {editLimitMessage(rawCounts, editStatus?.lastEdit ?? null)}
            </Text>
          )}
          {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
          <AuthButton
            label="원점수 저장"
            onPress={onSubmit}
            loading={saving}
            disabled={unavailable || noEditsLeft}
          />
          {!serverCounts && !!saved && !dirty && !notice && <Text style={styles.savedHint}>저장됨</Text>}
        </View>

        {rawInput.estimate && (
          <EstimateCard
            data={rawInput}
            calcStatus={calcStatus}
            onDone={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
          />
        )}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={theme.colors.paper} />
      <AppHeader title="수능 원점수 입력" subtitle="가채점" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.lead} lineBreakStrategyIOS="hangul-word">
            가채점 원점수를 넣으면 예상 표준점수·등급을 계산하고, 대학을 고를 때 환산점수를 자동으로 채워 드려요.
            실제 성적은 {SCORE_RELEASE_LABEL} 성적표로 확인하세요.
          </Text>
          {body()}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ───────────────────────── 예상 성적 ─────────────────────────

function EstimateCard({
  data,
  calcStatus,
  onDone,
}: {
  data: ISunungRawInputResponse;
  calcStatus: 'idle' | 'running' | 'done' | 'failed';
  onDone: () => void;
}) {
  const estimate = data.estimate!;
  const hasFallback = estimate.subjects.some((s) => s.percentileBasis === 'fallback');
  return (
    <View style={styles.estimate}>
      <Text style={styles.estimateTitle}>예상 성적</Text>
      <Text style={styles.estimateLead} lineBreakStrategyIOS="hangul-word">
        가채점 원점수로 계산한 예상값입니다.
      </Text>

      {!estimate.complete && (
        <Banner tone="info">
          {data.conversionReady
            ? `${estimate.missing.join(', ')}의 예상 표준점수를 아직 계산할 수 없습니다. 예상 등급컷이 반영되면 자동으로 채워집니다.`
            : '국어·수학·탐구의 예상 표준점수·등급은 예상 등급컷이 반영되면 자동으로 계산됩니다. 원점수만 먼저 저장해 두세요.'}
        </Banner>
      )}

      <View style={styles.table}>
        <View style={[styles.tableRow, styles.tableHead]}>
          <Text style={[styles.th, styles.colSubject]}>과목</Text>
          <Text style={[styles.th, styles.colNumber]}>원점수</Text>
          <Text style={[styles.th, styles.colNumber]}>표준점수</Text>
          <Text style={[styles.th, styles.colNarrow]}>등급</Text>
          <Text style={[styles.th, styles.colNumber]}>백분위</Text>
        </View>
        {estimate.subjects.map((subject) => (
          <View key={subject.area} style={styles.tableRow}>
            <Text style={[styles.td, styles.colSubject]} numberOfLines={1}>
              {subject.name}
            </Text>
            <Text style={[styles.td, styles.colNumber]}>{subject.raw}</Text>
            {subject.basis === 'missing' ? (
              <Text style={[styles.td, styles.pending]}>계산 준비 중</Text>
            ) : (
              <>
                <Text style={[styles.td, styles.colNumber]}>
                  {subject.basis === 'absolute' ? '—' : subject.standardScore}
                </Text>
                <Text style={[styles.td, styles.colNarrow, styles.grade]}>{subject.grade}</Text>
                <Text style={[styles.td, styles.colNumber]}>
                  {subject.basis === 'absolute' ? '—' : subject.percentile ?? '—'}
                  {subject.percentileBasis === 'fallback' ? '*' : ''}
                </Text>
              </>
            )}
          </View>
        ))}
      </View>
      {hasFallback && <Text style={styles.footnote}>* 백분위는 예상 표준점수로 추정한 값입니다.</Text>}

      {estimate.complete && (
        <>
          <View style={styles.calcRow}>
            {calcStatus === 'running' ? (
              <>
                <ActivityIndicator size="small" color={theme.colors.bronzeDeep} />
                <Text style={styles.calcText}>대학별 환산점수를 계산하는 중이에요</Text>
              </>
            ) : calcStatus === 'failed' ? (
              <Text style={styles.calcText} lineBreakStrategyIOS="hangul-word">
                환산점수 계산이 잠시 지연되고 있어요. 대학을 고르면 다시 계산합니다.
              </Text>
            ) : (
              <Text style={styles.calcText} lineBreakStrategyIOS="hangul-word">
                대학을 고르면 내 환산점수가 자동으로 채워져요.
              </Text>
            )}
          </View>
          <AuthButton label="대학 선택하러 가기" onPress={onDone} />
        </>
      )}
    </View>
  );
}

// ───────────────────────── 입력 조각 ─────────────────────────

function Centered({ text }: { text: string }) {
  return (
    <View style={styles.centered}>
      <ActivityIndicator color={theme.colors.bronzeDeep} />
      <Text style={styles.centeredText}>{text}</Text>
    </View>
  );
}

function Banner({ tone, children }: { tone: 'info' | 'caution' | 'error' | 'success'; children: React.ReactNode }) {
  const palette = {
    info: { bg: theme.colors.bronzeTint, fg: theme.colors.text, icon: 'information-circle-outline' as const },
    caution: { bg: theme.colors.cautionSoft, fg: theme.colors.caution, icon: 'alert-circle-outline' as const },
    error: { bg: theme.colors.negativeSoft, fg: theme.colors.negative, icon: 'alert-circle-outline' as const },
    success: { bg: theme.colors.positiveSoft, fg: theme.colors.positive, icon: 'checkmark-circle-outline' as const },
  }[tone];
  return (
    <View
      style={[styles.banner, { backgroundColor: palette.bg }]}
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name={palette.icon} size={18} color={palette.fg} />
      <Text style={[styles.bannerText, { color: palette.fg }]} lineBreakStrategyIOS="hangul-word">
        {children}
      </Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Chip({
  label,
  a11y,
  selected,
  onPress,
}: {
  label: string;
  /** 같은 이름의 칩이 여러 영역에 있어 영역 이름을 붙인다 (예: 탐구 1 물리학 Ⅰ) */
  a11y: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.chipPressed]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function ChipRow({
  prefix,
  subjects,
  value,
  onChange,
}: {
  prefix: string;
  subjects: SunungSubject[];
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {subjects.map((subject) => (
        <Chip
          key={subject.code}
          label={subject.label}
          a11y={`${prefix} ${subject.label}`}
          selected={value === subject.code}
          onPress={() => onChange(subject.code)}
        />
      ))}
    </View>
  );
}

/** 국어·수학: 공통·선택 원점수 두 칸 + 합계 */
function SplitFields({
  prefix,
  common,
  select,
  commonMax,
  selectMax,
  onCommon,
  onSelect,
}: {
  prefix: string;
  common: string;
  select: string;
  commonMax: number;
  selectMax: number;
  onCommon: (value: string) => void;
  onSelect: (value: string) => void;
}) {
  const c = intIn(common, commonMax);
  const s = intIn(select, selectMax);
  return (
    <View style={styles.splitWrap}>
      <View style={styles.splitRow}>
        <View style={styles.flex}>
          <Field
            label={`${prefix} 공통 원점수`}
            placeholder={`0~${commonMax}`}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={3}
            value={common}
            onChangeText={onCommon}
          />
        </View>
        <View style={styles.flex}>
          <Field
            label={`${prefix} 선택 원점수`}
            placeholder={`0~${selectMax}`}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={3}
            value={select}
            onChangeText={onSelect}
          />
        </View>
      </View>
      <Text style={styles.total}>
        합계 <Text style={styles.totalValue}>{c != null && s != null ? c + s : '—'}</Text> / 100
      </Text>
    </View>
  );
}

function RawField({
  label,
  max,
  value,
  onChange,
  grade,
}: {
  label: string;
  max: number;
  value: string;
  onChange: (value: string) => void;
  /** 절대평가 과목: 원점수로 바로 나오는 등급 */
  grade?: number | null;
}) {
  return (
    <Field
      label={label}
      placeholder={`0~${max}`}
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={3}
      value={value}
      onChangeText={onChange}
      trailing={grade != null ? <Text style={styles.gradeHint}>{grade}등급</Text> : undefined}
    />
  );
}

function ResearchPicker({
  prefix,
  type,
  setType,
  value,
  onChange,
  allowNone,
}: {
  prefix: string;
  type: ResearchType;
  setType: (type: ResearchType) => void;
  value: string;
  onChange: (code: string) => void;
  allowNone?: boolean;
}) {
  return (
    <View style={styles.research}>
      <View style={styles.chips}>
        {RESEARCH_TYPES.map((t) => (
          <Chip
            key={t}
            label={RESEARCH_TYPE_LABEL[t]}
            a11y={`${prefix} ${RESEARCH_TYPE_LABEL[t]}`}
            selected={type === t}
            onPress={() => {
              setType(t);
              if (researchTypeOfCode(value) !== t) onChange('');
            }}
          />
        ))}
        {allowNone && (
          <Chip label="응시 안 함" a11y={`${prefix} 응시 안 함`} selected={!value} onPress={() => onChange('')} />
        )}
      </View>
      <Text style={styles.subLabel}>과목</Text>
      <ChipRow prefix={prefix} subjects={RESEARCH_SUBJECTS[type]} value={value} onChange={onChange} />
      {type === 'vocational' && (
        <Text style={styles.footnote} lineBreakStrategyIOS="hangul-word">
          직업탐구는 입력·저장되지만 아직 대학별 환산점수 계산에는 반영되지 않습니다.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 16 },
  lead: { fontSize: 14, lineHeight: 22, color: theme.colors.textMuted },

  centered: { alignItems: 'center', gap: 12, paddingVertical: theme.spacing.xxl },
  centeredText: { fontSize: theme.typography.small, color: theme.colors.textMuted },

  panel: {
    alignItems: 'center',
    gap: 10,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    ...theme.shadow.card,
  },
  panelTitle: { fontSize: theme.typography.subheading, fontWeight: '800', color: theme.colors.text },
  panelText: { textAlign: 'center', fontSize: 13, lineHeight: 20, color: theme.colors.textMuted },
  panelButton: { alignSelf: 'stretch', marginTop: 6 },

  banner: { flexDirection: 'row', gap: 8, padding: 14, borderRadius: theme.radii.md },
  bannerText: { flex: 1, fontSize: 13, lineHeight: 20 },

  section: {
    padding: 18,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    gap: 14,
    ...theme.shadow.card,
  },
  sectionTitle: {
    fontSize: theme.typography.subheading,
    fontWeight: '800',
    letterSpacing: theme.tracking.heading,
    color: theme.colors.text,
  },
  subLabel: { fontSize: theme.typography.small, fontWeight: '700', color: theme.colors.text },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: theme.radii.pill,
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: theme.colors.surfaceMuted,
  },
  chipSelected: { borderColor: theme.colors.ink, backgroundColor: theme.colors.ink },
  chipPressed: { opacity: 0.8 },
  chipText: { fontSize: 14, fontWeight: '600', color: theme.colors.text },
  chipTextSelected: { color: theme.colors.ivory },

  research: { gap: 12 },
  splitWrap: { gap: 8 },
  splitRow: { flexDirection: 'row', gap: 12 },
  total: { fontSize: 13, color: theme.colors.textMuted },
  totalValue: { fontWeight: '800', color: theme.colors.text, ...theme.numeric },
  gradeHint: { paddingRight: 10, fontSize: 14, fontWeight: '800', color: theme.colors.bronzeDeep },

  submit: { gap: 12 },
  limit: { fontSize: 12, lineHeight: 18, color: theme.colors.textMuted },
  savedHint: { textAlign: 'center', fontSize: 12, color: theme.colors.textMuted },

  estimate: {
    padding: 18,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
    gap: 12,
  },
  estimateTitle: { fontSize: theme.typography.subheading, fontWeight: '800', color: theme.colors.text },
  estimateLead: { marginTop: -6, fontSize: 13, lineHeight: 20, color: theme.colors.textMuted },
  table: { borderRadius: theme.radii.md, borderWidth: 1, borderColor: theme.colors.line, overflow: 'hidden' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.line,
  },
  tableHead: { borderTopWidth: 0, backgroundColor: theme.colors.surfaceMuted },
  th: { fontSize: 11, fontWeight: '700', color: theme.colors.textMuted },
  td: { fontSize: 13, color: theme.colors.text, ...theme.numeric },
  colSubject: { flex: 1.6 },
  colNumber: { flex: 1, textAlign: 'right' },
  colNarrow: { flex: 0.7, textAlign: 'right' },
  grade: { fontWeight: '800' },
  pending: { flex: 2.7, textAlign: 'right', color: theme.colors.textSubtle },
  footnote: { fontSize: 12, lineHeight: 18, color: theme.colors.textMuted },
  calcRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  calcText: { flex: 1, fontSize: 13, lineHeight: 20, color: theme.colors.textMuted },
});
