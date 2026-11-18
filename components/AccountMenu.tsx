import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAuthContext } from '../lib/contexts/AuthContext';
import theme from '../lib/theme';
import BottomSheet from './BottomSheet';
import AuthButton from './AuthButton';

export default function AccountMenu() {
  const navigation = useNavigation<any>();
  const { user, isAuthenticated, logout, withdrawAccount } = useAuthContext();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const withdraw = () => Alert.alert('회원 탈퇴', 'T스쿨 통합 계정과 모의지원 기록이 삭제됩니다. 이 작업은 복구할 수 없습니다.', [
    { text: '취소', style: 'cancel' },
    { text: '탈퇴하기', style: 'destructive', onPress: () => Alert.alert('정말 탈퇴할까요?', '계정 삭제를 마지막으로 확인해주세요.', [
      { text: '취소', style: 'cancel' },
      { text: '영구 탈퇴', style: 'destructive', onPress: async () => {
        setBusy(true);
        try {
          const error = await withdrawAccount();
          if (error) Alert.alert('탈퇴 실패', String(error));
          else { setVisible(false); Alert.alert('탈퇴 완료', '계정 삭제가 완료되었습니다.'); }
        } finally { setBusy(false); }
      } },
    ]) },
  ]);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={isAuthenticated ? '내 계정' : '로그인'}
      onPress={() => isAuthenticated ? setVisible(true) : navigation.navigate('Login')}
      style={({ pressed }) => [styles.trigger, pressed && { opacity: 0.6 }]}>
      <Ionicons name="person-outline" size={17} color={theme.colors.text} />
      <Text style={styles.triggerText}>{isAuthenticated ? '내 계정' : '로그인'}</Text>
    </Pressable>
    <BottomSheet visible={visible} onClose={() => !busy && setVisible(false)} title="내 계정" subtitle="T스쿨 통합 계정으로 함께 이용하고 있어요.">
      <View style={styles.profile}>
        <View style={styles.avatar}><Ionicons name="person-outline" size={24} color={theme.colors.bronzeDeep} /></View>
        <View style={{ flex: 1 }}><Text style={styles.name}>{user?.nickname || user?.name || '회원'}</Text><Text style={styles.email}>{user?.email}</Text></View>
      </View>
      <AuthButton label="로그아웃" disabled={busy} onPress={() => Alert.alert('로그아웃', '로그아웃할까요?', [
        { text: '취소', style: 'cancel' }, { text: '로그아웃', onPress: async () => { setBusy(true); try { await logout(); setVisible(false); } finally { setBusy(false); } } },
      ])} />
      <Pressable accessibilityRole="button" onPress={withdraw} disabled={busy} style={styles.withdraw}><Text style={styles.withdrawText}>회원 탈퇴</Text></Pressable>
    </BottomSheet>
  </>;
}
const styles = StyleSheet.create({
  trigger: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 },
  triggerText: { fontSize: 13, fontWeight: '600', color: theme.colors.text },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18 },
  avatar: { width: 52, height: 52, borderRadius: 18, backgroundColor: theme.colors.bronzeTint, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 20, fontWeight: '700', color: theme.colors.text },
  email: { fontSize: 14, color: theme.colors.textMuted, marginTop: 4 },
  withdraw: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  withdrawText: { fontSize: 13, color: theme.colors.textMuted, textDecorationLine: 'underline' },
});
