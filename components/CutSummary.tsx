import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import theme from '../lib/theme';
import { riskVerdict } from '../lib/sunung';

interface CutSummaryProps {
  /** 작년 50%컷 (올해 환산 기준으로 옮긴 값) */
  minCut?: number | null;
  /** 작년 70%컷 */
  maxCut?: number | null;
  /** 위험도 -5 ~ +5 (내 환산점수가 있을 때만) */
  risk?: number | null;
}

const TONE = {
  positive: { fg: theme.colors.positive, bg: theme.colors.positiveSoft },
  caution: { fg: theme.colors.caution, bg: theme.colors.cautionSoft },
  negative: { fg: theme.colors.negative, bg: theme.colors.negativeSoft },
};

const isCut = (value: number | null | undefined): value is number =>
  value != null && Number.isFinite(value) && value > 0;

/**
 * 작년 입결 50%컷·70%컷과 내 점수의 위험도 판정 (작년 컷 기준 단계표).
 * 올해 예상 최초컷·추합컷 기준 판정은 T정시 기능이라 여기서 보여주지 않는다.
 */
export default function CutSummary({ minCut, maxCut, risk }: CutSummaryProps) {
  const verdict = riskVerdict(risk);
  if (!isCut(minCut) && !isCut(maxCut) && !verdict) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {isCut(minCut) && (
          <View>
            <Text style={styles.label}>작년 50%컷</Text>
            <Text style={styles.value}>{minCut.toFixed(1)}</Text>
          </View>
        )}
        {isCut(maxCut) && (
          <View>
            <Text style={styles.label}>작년 70%컷</Text>
            <Text style={styles.value}>{maxCut.toFixed(1)}</Text>
          </View>
        )}
        {verdict && (
          <View
            style={[styles.verdict, { backgroundColor: TONE[verdict.tone].bg }]}
            accessibilityLabel={`작년 입결 기준 위험도 ${verdict.label} ${verdict.step}`}
          >
            <Text style={[styles.verdictLabel, { color: TONE[verdict.tone].fg }]}>{verdict.label}</Text>
            <Text style={[styles.verdictStep, { color: TONE[verdict.tone].fg }]}>{verdict.step}</Text>
          </View>
        )}
      </View>
      <Text style={styles.note}>작년 입결을 올해 환산 기준으로 옮긴 값이에요. 위험도도 작년 입결 기준이에요.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 12,
    padding: 12,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.line,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSubtle,
  },
  value: {
    marginTop: 2,
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.text,
    ...theme.numeric,
  },
  verdict: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: theme.radii.pill,
  },
  verdictLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  verdictStep: {
    fontSize: 11,
    fontWeight: '700',
  },
  note: {
    fontSize: 11,
    lineHeight: 16,
    color: theme.colors.textSubtle,
  },
});
