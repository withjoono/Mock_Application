import React, { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../lib/theme';
import AppHeader from '../components/AppHeader';
import Field from '../components/Field';
import AuthButton from '../components/AuthButton';
import { useAuthContext } from '../lib/contexts/AuthContext';
import type { HubAuthMethod } from '../lib/auth-session';

export const LoginScreen = () => <AuthScreen />;
export const RegisterScreen = () => <AuthScreen register />;

function AuthScreen({ register = false }: { register?: boolean }) {
  const navigation = useNavigation<any>();
  const { loginWithEmail, loginWithHub } = useAuthContext();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'email' | HubAuthMethod | null>(null);
  const passwordRef = useRef<TextInput>(null);
  const submitting = useRef(false);
  const signIn = async () => {
    if (submitting.current) return;
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !password) {
      setError('이메일과 비밀번호를 확인해주세요.'); return;
    }
    submitting.current = true; setBusy('email');
    try {
      const message = await loginWithEmail(email.trim(), password);
      if (message) {
        setError(/간편|소셜|provider/i.test(message) ? 'Google로 가입한 계정입니다. Google로 계속하기를 눌러주세요.' : message);
      } else { setPassword(''); navigation.popToTop(); }
    } finally { submitting.current = false; setBusy(null); }
  };
  const hub = async (method: HubAuthMethod) => {
    if (submitting.current) return;
    submitting.current = true; setBusy(method); setError('');
    try {
      if (await loginWithHub(method) === 'success') navigation.popToTop();
    } catch (e: any) {
      const message = e?.response?.data?.message || e?.message;
      setError(Array.isArray(message) ? message.join('\n') : message || '로그인을 완료하지 못했습니다. 다시 시도해주세요.');
    } finally { submitting.current = false; setBusy(null); }
  };
  const googleAction = <AuthButton label="Google로 계속하기" onPress={() => hub('google')} loading={busy === 'google'} disabled={!!busy} backgroundColor={theme.colors.surface} textColor={theme.colors.text} style={styles.google}
    icon={<Ionicons name="logo-google" size={20} color={theme.colors.text} />} />;
  const divider = <View style={styles.divider}><View style={styles.line} /><Text style={styles.or}>{register ? '또는' : '또는 이메일로'}</Text><View style={styles.line} /></View>;
  return <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
    <StatusBar barStyle="dark-content" backgroundColor={theme.colors.paper} />
    <AppHeader title={register ? '회원가입' : '로그인'} onBack={() => navigation.goBack()} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.heading}>
          <Image source={require('../assets/brand-logo.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="T 모지 로고" />
          <Text style={styles.kicker}>YOUR NEXT POSSIBILITY</Text>
          <Text style={styles.title}>{register ? '가능성의 시작,\n하나의 계정으로.' : '다시 만나 반가워요.'}</Text>
          <Text style={styles.description}>{register ? 'T스쿨 · T수시 · T정시\n이메일 또는 Google 계정으로 함께 이용하세요.' : 'T스쿨에서 사용하던 이메일 또는\nGoogle 계정으로 이어서 시작하세요.'}</Text>
        </View>
        <View style={styles.form}>
          {!register && <>{googleAction}{divider}</>}
          {!register && <>
            <Field label="이메일" placeholder="name@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} editable={!busy} />
            <Field ref={passwordRef} label="비밀번호" placeholder="비밀번호를 입력해주세요" value={password} onChangeText={setPassword} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={signIn} editable={!busy}
              trailing={<Pressable style={styles.eye} onPress={() => setVisible(!visible)} accessibilityRole="button" accessibilityLabel={visible ? '비밀번호 숨기기' : '비밀번호 보기'}><Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.colors.textMuted} /></Pressable>} />
            <Pressable style={styles.forgot} accessibilityRole="link" onPress={() => Linking.openURL('https://www.tskool.kr/auth/reset-password').catch(() => setError('브라우저를 열지 못했습니다. 다시 시도해주세요.'))}><Text style={styles.smallLink}>비밀번호를 잊으셨나요?</Text></Pressable>
          </>}
          {!!error && <View style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite"><Ionicons name="information-circle-outline" size={19} color={theme.colors.negative} /><Text style={styles.errorText}>{error}</Text></View>}
          <AuthButton label={register ? '이메일로 회원가입' : '로그인'} onPress={() => register ? hub('register') : signIn()} loading={busy === (register ? 'register' : 'email')} disabled={!!busy} />
          {register && <>{divider}{googleAction}</>}
          <Text style={styles.note}>{register ? 'T스쿨 공식 가입 화면에서 본인 인증과 약관 동의를 완료하면 앱으로 돌아옵니다.' : 'Google로 가입했다면 Google로 계속하기를 선택해주세요.'}</Text>
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchHint}>{register ? '이미 계정이 있나요?' : '아직 계정이 없나요?'}</Text>
          <Pressable style={styles.switchButton} accessibilityRole="button" accessibilityLabel={register ? '로그인' : '회원가입'} disabled={!!busy} onPress={() => navigation.replace(register ? 'Login' : 'Register')}><Text style={styles.switchText}>{register ? '로그인' : '회원가입'}</Text><Ionicons name="arrow-forward" size={15} color={theme.colors.bronzeDeep} /></Pressable>
        </View>
        <View style={styles.footer}><Ionicons name="shield-checkmark-outline" size={14} color={theme.colors.textMuted} /><Text style={styles.footerText}>T스쿨 통합 계정으로 안전하게 연결됩니다</Text></View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { flexGrow: 1, paddingHorizontal: 28, paddingBottom: 24 },
  heading: { paddingTop: 8, paddingBottom: 22 },
  logo: { width: 56, height: 56, marginLeft: -8, marginBottom: 8 },
  kicker: { fontSize: 10, fontWeight: '700', letterSpacing: 2, color: theme.colors.bronzeDeep, marginBottom: 12 },
  title: { fontSize: 30, lineHeight: 42, fontWeight: '800', letterSpacing: -1.1, color: theme.colors.text },
  description: { marginTop: 10, fontSize: 14, lineHeight: 23, color: theme.colors.textMuted },
  form: { gap: 16 },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  forgot: { minHeight: 44, alignSelf: 'flex-end', justifyContent: 'center', marginTop: -12, marginBottom: -8 },
  smallLink: { fontSize: 12, color: theme.colors.textMuted },
  error: { flexDirection: 'row', gap: 8, backgroundColor: theme.colors.negativeSoft, padding: 14, borderRadius: 12 },
  errorText: { flex: 1, fontSize: 13, lineHeight: 20, color: theme.colors.negative },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 16, marginVertical: 4 },
  line: { flex: 1, height: 1, backgroundColor: theme.colors.line },
  or: { fontSize: 12, color: theme.colors.textMuted },
  google: { borderWidth: 1, borderColor: theme.colors.line },
  note: { fontSize: 12, lineHeight: 19, textAlign: 'center', color: theme.colors.textMuted, paddingHorizontal: 6 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, marginVertical: 20 },
  switchHint: { fontSize: 13, color: theme.colors.textMuted },
  switchButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  switchText: { fontSize: 14, fontWeight: '700', color: theme.colors.bronzeDeep },
  footer: { marginTop: 'auto', paddingTop: 20, flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center' },
  footerText: { fontSize: 11, color: theme.colors.textMuted },
});
