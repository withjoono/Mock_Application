import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import theme from '../lib/theme';
import { Axis, formatPct, position } from '../lib/gun-overview';

/** 내 위치 선 색 — T정시와 같이 빨간 세로선 */
export const MY_LINE_COLOR = theme.colors.negative;

interface PercentileTrackProps {
  axis: Axis;
  /** 작년 50%컷 누백 쪽 끝 (작을수록 상위) */
  lo: number | null;
  hi: number | null;
  /** 내 누백 — 세로선 */
  marker?: number | null;
  /** 내 누백이 막대 안에 있으면 진하게 */
  emphasize?: boolean;
  style?: ViewStyle;
}

/**
 * 누백 축 위의 막대 하나 (왼쪽이 상위).
 * 행을 위아래로 붙여 쌓으면 내 위치 세로선이 이어져 한 줄로 보인다.
 */
export default function PercentileTrack({ axis, lo, hi, marker, emphasize, style }: PercentileTrackProps) {
  const hasRange = lo != null && hi != null;
  const left = hasRange ? position(axis, lo) : 0;
  const right = hasRange ? position(axis, hi) : 0;
  return (
    <View style={[styles.track, style]} pointerEvents="none">
      <View style={styles.baseline} />
      {hasRange && (
        <View
          style={[
            styles.bar,
            emphasize ? styles.barStrong : styles.barSoft,
            { left: `${left * 100}%`, width: `${Math.max(0, right - left) * 100}%` },
          ]}
        />
      )}
      {marker != null && <View style={[styles.marker, { left: `${position(axis, marker) * 100}%` }]} />}
    </View>
  );
}

/** 축 눈금 (막대 칸과 같은 폭에 둔다) */
export function PercentileAxis({ axis, style }: { axis: Axis; style?: ViewStyle }) {
  return (
    <View style={[styles.axis, style]}>
      {axis.ticks.map((t, i) => {
        const p = position(axis, t);
        const align = i === 0 ? 'left' : i === axis.ticks.length - 1 ? 'right' : 'center';
        return (
          <Text
            key={t}
            style={[
              styles.tick,
              align === 'left' && { left: `${p * 100}%` },
              align === 'right' && { right: `${(1 - p) * 100}%` },
              align === 'center' && { left: `${p * 100}%`, transform: [{ translateX: -14 }], width: 28, textAlign: 'center' },
            ]}
          >
            {formatPct(t, 1)}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    position: 'relative',
    justifyContent: 'center',
    minHeight: 18,
  },
  baseline: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1,
    backgroundColor: theme.colors.line,
  },
  bar: {
    position: 'absolute',
    top: '50%',
    height: 12,
    marginTop: -6,
    minWidth: 6,
    borderRadius: 6,
  },
  barSoft: {
    backgroundColor: '#D9C7AE',
  },
  barStrong: {
    backgroundColor: theme.colors.bronzeDeep,
  },
  marker: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    backgroundColor: MY_LINE_COLOR,
  },
  axis: {
    position: 'relative',
    height: 16,
  },
  tick: {
    position: 'absolute',
    top: 0,
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.textSubtle,
    ...theme.numeric,
  },
});
