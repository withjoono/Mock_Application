import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../lib/theme';
import { OVERVIEW_GUNS, OverviewGun, formatPct } from '../lib/gun-overview';

interface GunOverviewEntryProps {
  onOpen: (gun: OverviewGun) => void;
  /** 내 누백 — 있으면 카드에 함께 보여준다 */
  myPercentile?: number | null;
}

/** 지원 화면의 '가·나·다군 한눈에 보기' 입구 */
export default function GunOverviewEntry({ onOpen, myPercentile }: GunOverviewEntryProps) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <Ionicons name="analytics-outline" size={18} color={theme.colors.bronze} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>가·나·다군 한눈에 보기</Text>
          <Text style={styles.text} lineBreakStrategyIOS="hangul-word">
            {myPercentile != null
              ? `내 누백 상위 ${formatPct(myPercentile)} 주변 대학을 작년 입결 그래프로 보여드려요.`
              : '대학별 작년 입결을 그래프로 한눈에 비교해요.'}
          </Text>
        </View>
      </View>
      <View style={styles.buttons}>
        {OVERVIEW_GUNS.map((gun) => (
          <Pressable
            key={gun}
            onPress={() => onOpen(gun)}
            accessibilityRole="button"
            accessibilityLabel={`${gun}군 한눈에 보기`}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          >
            <Text style={styles.buttonText}>{gun}군</Text>
            <Ionicons name="chevron-forward" size={14} color={theme.colors.ivoryMuted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    gap: 14,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.ink,
    ...theme.shadow.card,
  },
  head: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.inkRaised,
  },
  title: {
    fontSize: theme.typography.subheading,
    fontWeight: '800',
    letterSpacing: theme.tracking.heading,
    color: theme.colors.ivory,
  },
  text: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 19,
    color: theme.colors.ivoryMuted,
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.inkLine,
    backgroundColor: theme.colors.inkRaised,
  },
  buttonPressed: {
    backgroundColor: '#3B413B',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.ivory,
  },
});
