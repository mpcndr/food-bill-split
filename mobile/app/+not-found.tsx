/** ลิงก์หรือหน้าที่ไม่มีในแอป */
import { router } from 'expo-router';
import { ErrorScreen } from '../src/components/ErrorScreen';
import { useStore } from '../src/store';

export default function NotFound() {
  const store = useStore();
  return <ErrorScreen kind="notFound" mascot={store.companion !== 'hidden'} primary={{ label: 'กลับหน้าแรก', onPress: () => router.replace('/') }} />;
}
