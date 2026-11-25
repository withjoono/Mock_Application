import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../lib/theme';
import { useAuthContext } from '../lib/contexts/AuthContext';
import { useSunungScore } from '../lib/contexts/SunungScoreContext';
import { SCORE_RELEASE_LABEL, summarizeEstimate } from '../lib/sunung';

interface SunungScoreCardProps {
  /** 원점수 입력 화면 열기 */
  onPressInput: () => void;
  onPressLogin: () => void;
}

/**
 * 정시 화면 맨 앞의 "내 수능 성적" 카드.
 * 성적 발표 전에는 환산점수를 알 수 없으므로, 가채점 원점수 입력을 여기서 먼저 안내한다.
 */
export default function SunungScoreCard({ onPressInput, onPressLogin }: SunungScoreCardProps) {
  const { isAuthenticated } = useAuthContext();
  const { rawInput, status, calcStatus, refresh } = useSunungScore();

  const action = (label: string, onPress: () => void, icon: keyof typeof Ionicons.glyphMap = 'create-outline') => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
    >
      <Ionicons name={icon} size={15} color={theme.colors.ivory} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );

  const shell = (body: React.ReactNode) => (
    <View style={styles.card}>
      <View style={styles.kickerRow}>
        <Ionicons name="school-outline" size={15} color={theme.colors.bronzeDeep} />
        <Text style={styles.kicker}>내 수능 성적</Text>
      </View>
      {body}
    </View>
  );

  if (!isAuthenticated) {
    return shell(
      <>
        <Text style={styles.title}>가채점 원점수만 넣으면 돼요</Text>
        <Text style={styles.text} lineBreakStrategyIOS="hangul-word">
          로그인하고 수능 원점수를 입력하면 예상 등급과 대학별 환산점수를 자동으로 계산해요.
        </Text>
        {action('로그인하고 원점수 입력', onPressLogin, 'log-in-outline')}
      </>,
    );
  }

  if (status === 'error' && !rawInput) {
    return shell(
      <>
        <Text style={styles.title}>성적을 불러오지 못했어요</Text>
        <Text style={styles.text}>네트워크를 확인하고 다시 시도해 주세요.</Text>
        {action('다시 불러오기', () => void refresh(), 'refresh')}
      </>,
    );
  }

  if (!rawInput) {
    return shell(
      <View style={styles.loadingRow}>
        <ActivityIndicator size="small" color={theme.colors.bronzeDeep} />
        <Text style={styles.text}>성적을 불러오는 중</Text>
      </View>,
    );
  }

  // 성적표 점수(표준점수)를 T정시에 입력한 경우 — 그 점수가 기준이다
  if (rawInput.scoreSource === 'standard') {
    return shell(
      <>
        <Text style={styles.title}>성적표 점수로 계산하고 있어요</Text>
        <Text style={styles.text} lineBreakStrategyIOS="hangul-word">
          T정시에 입력한 성적표 점수로 대학별 환산점수를 채워요. 대학을 고르면 점수가 자동으로 들어갑니다.
        </Text>
        <CalcLine status={calcStatus} />
      </>,
    );
  }

  if (!rawInput.raw) {
    return shell(
      <>
        <Text style={styles.title}>수능 원점수를 먼저 입력해 주세요</Text>
        <Text style={styles.text} lineBreakStrategyIOS="hangul-word">
          성적 발표({SCORE_RELEASE_LABEL}) 전에는 가채점 원점수로 예상 등급과 대학별 환산점수를 계산해요.
        </Text>
        {action('수능 원점수 입력', onPressInput)}
      </>,
    );
  }

  const complete = !!rawInput.estimate?.complete;
  const subjects = summarizeEstimate(rawInput.estimate);
  return shell(
    <>
      <View style={styles.headRow}>
        <Text style={styles.title}>{complete ? '가채점 예상 성적' : '원점수를 저장했어요'}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="원점수 수정"
          onPress={onPressInput}
          hitSlop={8}
          style={({ pressed }) => [styles.editButton, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.editText}>보기·수정</Text>
          <Ionicons name="chevron-forward" size={13} color={theme.colors.bronzeDeep} />
        </Pressable>
      </View>
      {complete ? (
        <View style={styles.subjects}>
          {subjects.map((subject) => (
            <View key={subject.label} style={styles.subject}>
              <Text style={styles.subjectLabel}>{subject.label}</Text>
              <Text style={styles.subjectValue}>{subject.value}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.text} lineBreakStrategyIOS="hangul-word">
          예상 등급컷이 반영되면 예상 성적과 대학별 환산점수가 자동으로 계산돼요.
        </Text>
      )}
      {complete && <CalcLine status={calcStatus} />}
    </>,
  );
}

function CalcLine({ status }: { status: 'idle' | 'running' | 'done' | 'failed' }) {
  if (status === 'running') {
    return (
      <View style={styles.loadingRow}>
        <ActivityIndicator size="small" color={theme.colors.bronzeDeep} />
        <Text style={styles.note}>대학별 환산점수를 계산하는 중이에요</Text>
      </View>
    );
  }
  if (status === 'failed') {
    return <Text style={styles.note}>환산점수 계산이 잠시 지연되고 있어요. 대학을 고르면 다시 계산합니다.</Text>;
  }
  return <Text style={styles.note}>대학을 고르면 내 환산점수가 자동으로 채워져요.</Text>;
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
    gap: 10,
    ...theme.shadow.card,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.bronzeDeep,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontSize: theme.typography.subheading,
    fontWeight: '800',
    letterSpacing: theme.tracking.heading,
    color: theme.colors.text,
  },
  text: {
    fontSize: 13,
    lineHeight: 20,
    color: theme.colors.textMuted,
  },
  note: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: theme.colors.textMuted,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  action: {
    marginTop: 4,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.ink,
  },
  actionPressed: {
    opacity: 0.88,
  },
  actionText: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.ivory,
  },
  editButton: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  editText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.bronzeDeep,
  },
  subjects: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subject: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.line,
  },
  subjectLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSubtle,
  },
  subjectValue: {
    marginTop: 1,
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.text,
    ...theme.numeric,
  },
});
