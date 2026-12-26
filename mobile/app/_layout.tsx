import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { useFonts } from 'expo-font';
import { FONT_FILES } from '../src/fonts';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider } from '../src/store';
import { ErrorScreen } from '../src/components/ErrorScreen';
import { C } from '../src/theme';

/** แอปพังระหว่างวาดหน้า: อยู่นอก StoreProvider ห้ามใช้ useStore หรือ router ตรงนี้ */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => console.error(error), [error]);
  return (
    <SafeAreaProvider>
      <ErrorScreen kind="crash" primary={{ label: 'ลองใหม่', onPress: () => void retry() }} />
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  // Kanit ต้องโหลดก่อน ไม่งั้นหน้าแรกจะกระพริบจากฟอนต์ระบบ ถ้าโหลดพลาดก็เปิดแอปต่อด้วยฟอนต์ระบบ
  const [loaded, error] = useFonts(FONT_FILES);
  if (!loaded && !error) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="start" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.6, 0.9] }} />
          <Stack.Screen name="tutorial" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="bill/[id]/index" />
          <Stack.Screen name="bill/[id]/people" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="bill/[id]/item" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="bill/[id]/share" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.85, 1] }} />
          <Stack.Screen name="bill/[id]/delete" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.8, 1] }} />
          <Stack.Screen name="bill/[id]/charges" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="bill/[id]/summary" />
          <Stack.Screen name="bill/[id]/scan" />
          <Stack.Screen name="bill/[id]/receipt" />
          <Stack.Screen name="bill/[id]/done" />
          <Stack.Screen name="bill/[id]/details" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.85, 1] }} />
          <Stack.Screen name="bill/[id]/invite" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.75, 1] }} />
          <Stack.Screen name="join" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="payout" />
          <Stack.Screen name="mascot" />
          <Stack.Screen name="gangs" />
          <Stack.Screen name="gang" options={{ presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.85, 1] }} />
          <Stack.Screen name="auth" options={{ animation: 'none' }} />
        </Stack>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
