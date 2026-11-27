import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import theme from '../lib/theme';
import { fetchPastResults } from '../lib/api/features/tjungsi';
import {
  Axis,
  PastResultRow,
  axisFor,
  formatPct,
  formatScore,
  hasAnyPastValue,
} from '../lib/gun-overview';
import PercentileTrack, { MY_LINE_COLOR, PercentileAxis } from './PercentileTrack';

interface PastResultsPanelProps {
  /** jungsi.js_admission.id */
  admissionId: number;
  /** 내 누백 — 있으면 그래프에 빨간 세로선 */
  myPercentile?: number | null;
}

type State =
  | { phase: 'loading' }
  | { phase: 'done'; rows: PastResultRow[] }
  | { phase: 'failed' };

/**
 * 연도별 입결 — 모집인원·경쟁률·충원·실질 경쟁률·50%/70%컷·그해 누백.
 * 그해 환산 기준이 해마다 달라 점수끼리는 바로 비교하지 않고, 누백 그래프로 견준다.
 */
export default function PastResultsPanel({ admissionId, myPercentile }: PastResultsPanelProps) {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ phase: 'loading' });
    fetchPastResults(admissionId)
      .then((rows) => !cancelled && setState({ phase: 'done', rows: rows.filter(hasAnyPastValue) }))
      .catch(() => !cancelled && setState({ phase: 'failed' }));
    return () => {
      cancelled = true;
    };
  }, [admissionId, attempt]);

  const rows = state.phase === 'done' ? state.rows : [];
  const pctRows = rows.filter((r) => r.pct50 != null || r.pct70 != null);
  const axis: Axis = useMemo(
    () =>
      axisFor(
        pctRows.map((r) => ({
          key: String(r.year),
          universityName: '',
          region: '',
          field: '',
          units: [],
          lo: r.pct50 ?? r.pct70,
          hi: r.pct70 ?? r.pct50,
        })),
        myPercentile ?? null,
        3,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, myPercentile],
  );

  if (state.phase === 'loading') {
    return (
      <View style={[styles.wrap, styles.center]}>
        <ActivityIndicator size="small" color={theme.colors.bronzeDeep} />
        <Text style={styles.muted}>연도별 입결을 불러오는 중</Text>
      </View>
    );
  }
  if (state.phase === 'failed') {
    return (
      <View style={[styles.wrap, styles.center]}>
        <Text style={styles.muted}>입결을 불러오지 못했어요.</Text>
        <Pressable onPress={() => setAttempt((n) => n + 1)} hitSlop={8} accessibilityRole="button">
          <Text style={styles.retry}>다시 시도</Text>
        </Pressable>
      </View>
    );
  }
  if (rows.length === 0) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.muted}>공개된 지난 입결이 없는 모집단위예요.</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {pctRows.length > 0 && (
        <View>
          <View style={styles.headRow}>
            <Text style={styles.sectionTitle}>해마다 합격선 (누백)</Text>
            <View style={styles.legend}>
              <View style={styles.legendBar} />
              <Text style={styles.legendText}>50~70%컷</Text>
              {myPercentile != null && (
                <>
                  <View style={styles.legendLine} />
                  <Text style={styles.legendText}>내 누백 {formatPct(myPercentile)}</Text>
                </>
              )}
            </View>
          </View>
          {pctRows.map((r) => {
            const lo = r.pct50 ?? r.pct70;
            const hi = r.pct70 ?? r.pct50;
            return (
              <View key={r.year} style={styles.chartRow}>
                <Text style={styles.chartYear}>{r.year}</Text>
                <PercentileTrack
                  axis={axis}
                  lo={lo}
                  hi={hi}
                  marker={myPercentile}
                  emphasize={myPercentile != null && hi != null && myPercentile <= hi}
                  style={styles.chartTrack}
                />
                <Text style={styles.chartValue}>
                  {r.pct50 != null && r.pct70 != null
                    ? `${formatPct(r.pct50)}~${formatPct(r.pct70)}`
                    : formatPct(lo)}
                </Text>
              </View>
            );
          })}
          <View style={styles.chartRow}>
            <Text style={styles.chartYear} />
            <PercentileAxis axis={axis} style={styles.chartTrack} />
            <Text style={styles.chartValue} />
          </View>
        </View>
      )}

      <View>
        <Text style={styles.sectionTitle}>연도별 입결</Text>
        <View style={[styles.tr, styles.thead]}>
          <Text style={[styles.th, styles.cYear]}>연도</Text>
          <Text style={[styles.th, styles.cNum]}>모집</Text>
          <Text style={[styles.th, styles.cRatio]}>경쟁률</Text>
          <Text style={[styles.th, styles.cNum]}>충원</Text>
          <Text style={[styles.th, styles.cRatio]}>실질</Text>
          <Text style={[styles.th, styles.cCut]}>50% / 70%컷</Text>
        </View>
        {rows.map((r) => (
          <View key={r.year} style={styles.tr}>
            <Text style={[styles.td, styles.cYear, styles.tdStrong]}>{r.year}</Text>
            <Text style={[styles.td, styles.cNum]}>{r.recruitment ?? '-'}</Text>
            <Text style={[styles.td, styles.cRatio]}>{r.competition == null ? '-' : Number(r.competition.toFixed(2))}</Text>
            <Text style={[styles.td, styles.cNum]}>{r.additional ?? '-'}</Text>
            <Text style={[styles.td, styles.cRatio, styles.tdStrong]}>
              {r.realCompetition == null ? '-' : Number(r.realCompetition.toFixed(2))}
            </Text>
            <Text style={[styles.td, styles.cCut]}>
              {formatScore(r.cut50, 1)} / {formatScore(r.cut70, 1)}
            </Text>
          </View>
        ))}
        <Text style={styles.note} lineBreakStrategyIOS="hangul-word">
          실질 경쟁률 = 지원자(모집 × 경쟁률) ÷ (모집 + 충원). 컷 점수는 그해 환산 기준이라 연도끼리는 누백으로 비교하세요.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 10,
    padding: 12,
    gap: 14,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.line,
  },
  center: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  muted: {
    fontSize: 12,
    color: theme.colors.textMuted,
  },
  retry: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.bronzeDeep,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.colors.text,
    marginBottom: 4,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendBar: {
    width: 14,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D9C7AE',
  },
  legendLine: {
    marginLeft: 6,
    width: 2,
    height: 12,
    backgroundColor: MY_LINE_COLOR,
  },
  legendText: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.textSubtle,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  chartYear: {
    width: 34,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textMuted,
    ...theme.numeric,
  },
  chartTrack: {
    flex: 1,
    minHeight: 24,
  },
  chartValue: {
    width: 86,
    paddingVertical: 4,
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.text,
    ...theme.numeric,
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.line,
  },
  thead: {
    paddingVertical: 4,
  },
  th: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.textSubtle,
  },
  td: {
    fontSize: 12,
    color: theme.colors.text,
    ...theme.numeric,
  },
  tdStrong: {
    fontWeight: '800',
  },
  cYear: { width: 38 },
  cNum: { width: 36, textAlign: 'right' },
  cRatio: { width: 44, textAlign: 'right' },
  cCut: { flex: 1, textAlign: 'right' },
  note: {
    marginTop: 8,
    fontSize: 11,
    lineHeight: 16,
    color: theme.colors.textSubtle,
  },
});
