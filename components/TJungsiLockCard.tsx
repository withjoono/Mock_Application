import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../lib/theme';

/** T정시(웹) 주소 */
export const TJUNGSI_URL = 'https://tjungsi.kr';

/**
 * 앱 안에서 T정시로 가는 버튼을 보일지.
 * 스토어 심사에서 "앱 밖 결제로 이끄는 버튼"으로 지적받으면 false 로 바꾸면 된다 — 안내 문구는 그대로 남는다.
 * (App Store 3.1.3 — 무료 앱이 앱 밖 유료 서비스로 구매를 유도하는 버튼·링크를 두는 것을 제한한다)
 */
export const SHOW_TJUNGSI_LINK = true;

const LOCKED = [
  { title: '예상 최초컷 · 추합컷', text: '올해 최초합·추가합격 마감선 추정' },
  { title: '대학별 유불리', text: '같은 표점합이라도 대학마다 유리한지 불리한지' },
];

const open = () => {
  Linking.openURL(TJUNGSI_URL).catch(() => undefined);
};

/**
 * T모지에서 보여주지 않는 T정시 기능 안내 (2026-11-27 사용자 결정).
 * T모지는 환산점수·지난 입결·모의지원 등수까지, 예측컷·대학별 유불리는 T정시에서.
 * 앱 안에서는 가격·결제 문구를 쓰지 않는다(스토어 정책).
 */
export default function TJungsiLockCard({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <Pressable
        onPress={SHOW_TJUNGSI_LINK ? open : undefined}
        disabled={!SHOW_TJUNGSI_LINK}
        accessibilityRole={SHOW_TJUNGSI_LINK ? 'link' : 'text'}
        style={({ pressed }) => [styles.strip, pressed && { opacity: 0.7 }]}
      >
        <Ionicons name="lock-closed" size={13} color={theme.colors.bronzeDeep} />
        <Text style={styles.stripText} numberOfLines={2} lineBreakStrategyIOS="hangul-word">
          예상 최초컷·추합컷과 대학별 유불리는 <Text style={styles.stripStrong}>T정시</Text>에서 볼 수 있어요
        </Text>
        {SHOW_TJUNGSI_LINK && <Ionicons name="open-outline" size={14} color={theme.colors.bronzeDeep} />}
      </Pressable>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.kickerRow}>
        <Ionicons name="lock-closed" size={14} color={theme.colors.bronzeDeep} />
        <Text style={styles.kicker}>T정시에서만</Text>
      </View>
      <Text style={styles.title}>올해 컷 예측은 T정시에서</Text>
      <View style={styles.rows}>
        {LOCKED.map((item) => (
          <View key={item.title} style={styles.row}>
            <View style={styles.lockDot}>
              <Ionicons name="lock-closed" size={12} color={theme.colors.textSubtle} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.rowText} lineBreakStrategyIOS="hangul-word">{item.text}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text style={styles.note} lineBreakStrategyIOS="hangul-word">
        T모지에서는 내 환산점수, 작년까지의 입결, 모의지원 등수를 무료로 볼 수 있어요.
      </Text>
      {SHOW_TJUNGSI_LINK && (
        <Pressable
          onPress={open}
          accessibilityRole="link"
          accessibilityLabel="T정시 열기"
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.88 }]}
        >
          <Text style={styles.buttonText}>T정시 열기</Text>
          <Ionicons name="open-outline" size={15} color={theme.colors.ivory} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.bronzeTint,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.bronzeLine,
  },
  stripText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: theme.colors.textMuted,
  },
  stripStrong: {
    fontWeight: '800',
    color: theme.colors.bronzeDeep,
  },
  card: {
    padding: 18,
    gap: 10,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.bronzeLine,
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
  title: {
    fontSize: theme.typography.subheading,
    fontWeight: '800',
    letterSpacing: theme.tracking.heading,
    color: theme.colors.text,
  },
  rows: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lockDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.line,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.text,
  },
  rowText: {
    marginTop: 1,
    fontSize: 12,
    lineHeight: 17,
    color: theme.colors.textMuted,
  },
  note: {
    fontSize: 12,
    lineHeight: 18,
    color: theme.colors.textSubtle,
  },
  button: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.ink,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.ivory,
  },
});
