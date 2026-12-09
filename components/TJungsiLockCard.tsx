import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../lib/theme';

/** T정시(웹) 주소 */
export const TJUNGSI_URL = 'https://tjungsi.kr';

/**
 * T정시 3일 무료 이용권 (2026-12-09 사용자 요청: T모지에서 T정시 3일 무료를 써 보게 하는 유인).
 * 공개 쿠폰 TJ3DAY — T정시 서버 코드에 들어 있다(Jungsi `jungsi-coupon.service.ts BUILTIN_TRIAL_COUPONS`).
 * 이 주소로 열면 T정시 이용권 화면이 로그인 뒤 쿠폰을 자동으로 확인해, '3일 무료로 바로 열기' 한 번이면 열린다.
 */
export const TJUNGSI_TRIAL_CODE = 'TJ3DAY';
export const TJUNGSI_TRIAL_URL = `${TJUNGSI_URL}/promo?coupon=${TJUNGSI_TRIAL_CODE}#preorder`;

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
  Linking.openURL(TJUNGSI_TRIAL_URL).catch(() => undefined);
};

/**
 * T모지에서 보여주지 않는 T정시 기능 안내 (2026-11-27 사용자 결정) + T정시 3일 무료 이용권 권유(2026-12-09).
 * T모지는 환산점수·지난 입결·모의지원 등수까지, 예측컷·대학별 유불리는 T정시에서 — 3일 무료로 먼저 써 보게 한다.
 * 앱 안에서는 가격·결제 문구를 쓰지 않는다(스토어 정책). 무료 체험 안내만 한다.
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
          예상 최초컷·추합컷과 대학별 유불리, <Text style={styles.stripStrong}>T정시 3일 무료</Text>로 바로 확인해 보세요
        </Text>
        {SHOW_TJUNGSI_LINK && <Ionicons name="open-outline" size={14} color={theme.colors.bronzeDeep} />}
      </Pressable>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.kickerRow}>
        <Ionicons name="lock-closed" size={14} color={theme.colors.bronzeDeep} />
        <Text style={styles.kicker}>T정시 3일 무료</Text>
      </View>
      <Text style={styles.title}>올해 컷 예측, 3일 무료로 써 보세요</Text>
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
      <View style={styles.codeRow}>
        <Text style={styles.codeLabel}>쿠폰</Text>
        <Text style={styles.code} selectable>{TJUNGSI_TRIAL_CODE}</Text>
      </View>
      <Text style={styles.note} lineBreakStrategyIOS="hangul-word">
        버튼을 누르면 쿠폰이 들어간 T정시 화면이 열려요. 이 앱과 같은 T스쿨 계정으로 로그인하고
        '3일 무료로 바로 열기'를 누르면 72시간 동안 모든 정시 기능이 열립니다. 입력한 성적도 그대로 이어져요.
      </Text>
      {SHOW_TJUNGSI_LINK && (
        <Pressable
          onPress={open}
          accessibilityRole="link"
          accessibilityLabel="T정시 3일 무료로 써 보기"
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.88 }]}
        >
          <Text style={styles.buttonText}>3일 무료로 써 보기</Text>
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
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: theme.colors.bronzeDeep,
    backgroundColor: theme.colors.bronzeTint,
  },
  codeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.bronzeDeep,
  },
  code: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 2,
    color: theme.colors.text,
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
