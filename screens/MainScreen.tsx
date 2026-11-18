import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, Image, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMockApplication } from '../lib/hooks/useMockApplication';
import { useAuthContext } from '../lib/contexts/AuthContext';
import theme from '../lib/theme';
import AuthButton from '../components/AuthButton';
import AccountMenu from '../components/AccountMenu';
import SeasonApplyScreen from './SeasonApplyScreen';

/** Hub의 활성 정시 시즌으로 바로 진입. 다른 시즌이나 데모로 대체하지 않는다. */
export default function MainScreen() {
  const { seasons, fetchSeasons, isLoading, error } = useMockApplication();
  const { isAuthenticated, isLoading: authLoading } = useAuthContext();
  useEffect(() => {
    if (!authLoading) fetchSeasons(isAuthenticated);
  }, [authLoading, fetchSeasons, isAuthenticated]);
  const season = useMemo(() => seasons
    .filter((item) => item.seasonType === 'JUNGSI' && item.isActive)
    .sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || b.year - a.year || b.id - a.id)[0], [seasons]);
  if (season && !authLoading) return <SeasonApplyScreen key={season.id} season={season} />;
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={theme.colors.paper} />
      <View style={styles.header}><Text style={styles.brand}>T정시</Text><AccountMenu /></View>
      <View style={styles.center}>
        <Image source={require('../assets/brand-logo.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>{authLoading || isLoading ? '나의 다음 가능성을 준비 중' : error ? '연결을 잠시 확인해주세요' : '정시 시즌을 준비하고 있어요'}</Text>
        <Text style={styles.description}>{authLoading || isLoading ? '정시 모의지원 정보를 불러오고 있습니다.' : error ? '네트워크를 확인하고 다시 시도해주세요.' : '정시 시즌이 등록되면 이곳에서 바로 시작할 수 있어요.'}</Text>
        {authLoading || isLoading ? <ActivityIndicator color={theme.colors.bronzeDeep} /> : <AuthButton label="다시 불러오기" onPress={() => fetchSeasons(isAuthenticated)} />}
      </View>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.paper },
  header: { padding: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 22, fontWeight: '800', color: theme.colors.text },
  center: { flex: 1, justifyContent: 'center', padding: 32, gap: 20 },
  logo: { width: 100, height: 100, alignSelf: 'center' },
  title: { fontSize: 23, fontWeight: '700', textAlign: 'center', color: theme.colors.text },
  description: { fontSize: 15, lineHeight: 23, color: theme.colors.textMuted, textAlign: 'center' },
});
