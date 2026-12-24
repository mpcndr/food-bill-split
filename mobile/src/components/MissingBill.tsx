/**
 * บิลนี้ไม่มีในเครื่อง (เช่น เปิดจากลิงก์): ถามเซิร์ฟเวอร์ก่อน ถ้าเราอยู่ในบิล บิลจะเข้ามาในเครื่องแล้วเปิดต่อเลย
 * ถ้าเปิดไม่ได้ ข้อความที่บอกเหตุผลมาจากเซิร์ฟเวอร์ (message) แก้คำได้ที่หลังบ้านที่เดียว
 */
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { ApiError, billsApi } from '../api';
import { useStore } from '../store';
import { C } from '../theme';
import { ErrorScreen, type ErrorKind } from './ErrorScreen';

function kindOf(e: ApiError): ErrorKind {
  if (e.status === 0) return 'offline';
  if (e.status === 403) return 'noAccess';
  if (e.status === 404) return 'billNotFound';
  return e.status >= 500 ? 'server' : 'badRequest';
}

export function MissingBill({ id }: { id: string | undefined }) {
  const store = useStore();
  const { adoptBill } = store;
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    setError(null);
    if (!id) return setError(new ApiError('', 404));
    let live = true;
    billsApi
      .get(id)
      .then((r) => live && adoptBill(r.bill, r.permissions))
      .catch((e) => live && setError(e instanceof ApiError ? e : new ApiError('', 500)));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- adoptBill changes with every store update
  }, [id]);
  useEffect(() => load(), [load]);

  if (!error) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  const kind = kindOf(error);
  const home = { label: 'กลับหน้าแรก', onPress: () => router.replace('/') };
  const retry = { label: 'ลองใหม่', onPress: () => void load() };
  const again = kind === 'offline' || kind === 'server';
  return (
    <ErrorScreen
      kind={kind}
      message={kind === 'offline' ? undefined : error.message}
      mascot={store.companion !== 'hidden'}
      primary={again ? retry : home}
      secondary={again ? home : kind === 'badRequest' ? undefined : { label: 'ใส่รหัสเข้าบิล', onPress: () => router.replace('/join') }}
    />
  );
}
