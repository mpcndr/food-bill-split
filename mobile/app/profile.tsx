/**
 * โปรไฟล์: ชื่อเล่นที่เพื่อนเห็นตอนชวนหรือขอเข้าบิล และเข้าสู่ระบบ (ไม่บังคับ)
 * ไม่เข้าระบบก็ใช้ได้ทุกอย่าง บิลผูกกับเครื่องนี้ เข้าระบบแล้วบิลผูกกับบัญชี เปลี่ยนเครื่องก็ไม่หาย
 * LINE / Google: เปิดหน้าเข้าสู่ระบบในเบราว์เซอร์ เซิร์ฟเวอร์คุยกับ LINE / Google เอง แล้วส่งกลับเข้าแอป
 * Apple (เฉพาะ iPhone): ใช้หน้าต่างของระบบ แล้วให้เซิร์ฟเวอร์ตรวจ
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '../src/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import { LogOut } from 'lucide-react-native';
import { APP_BUILT, APP_VERSION } from '@bill/shared';
import { authApi, roomsApi, serverVersion, type Provider, type SignedIn } from '../src/api';
import { useStore } from '../src/store';
import { Avatar, Button, Header, T } from '../src/components/ui';
import { BRAND, C, R } from '../src/theme';
import { FONT, INPUT_FONT } from '../src/fonts';

const PROVIDER_NAME: Record<Provider, string> = { line: 'LINE', google: 'Google', apple: 'Apple' };

export default function ProfileScreen() {
  const { then } = useLocalSearchParams<{ then?: string }>();
  const store = useStore();
  const [name, setName] = useState(store.myName);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<Record<Provider, boolean> | null>(null);
  const [appleReady, setAppleReady] = useState(false);
  const [server, setServer] = useState<string | null | undefined>(undefined);
  const clean = name.replace(/\s+/g, ' ').trim();
  const account = store.account;

  useEffect(() => {
    authApi.providers().then(setProviders).catch(() => setProviders(null));
    serverVersion().then(setServer);
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleReady).catch(() => undefined);
  }, []);

  const done = () => {
    if (then) router.replace(then as Href);
    else router.back();
  };

  const save = async () => {
    if (!clean) return;
    setBusy('save');
    setError(null);
    try {
      await roomsApi.setName(clean);
      store.setMyName(clean);
      done();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const finish = async (signIn: () => Promise<SignedIn | null>, who: string) => {
    setBusy(who);
    setError(null);
    try {
      await store.flushSync(); // bills on this phone reach the server before they move into the account
      const r = await signIn();
      if (!r) return;
      await store.signedIn(r);
      if (r.name) setName(r.name);
      if (then && (r.name || clean)) done();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const withBrowser = (provider: 'line' | 'google') =>
    finish(async () => {
      const returnUrl = Linking.createURL('auth');
      const { url } = await authApi.start(provider, returnUrl);
      const res = await WebBrowser.openAuthSessionAsync(url, returnUrl);
      if (res.type !== 'success') return null;
      const q = Linking.parse(res.url).queryParams ?? {};
      if (typeof q.code === 'string') return authApi.finish(q.code);
      if (q.error === 'cancelled') return null;
      throw new Error(`เข้าด้วย ${PROVIDER_NAME[provider]} ไม่สำเร็จ ลองใหม่อีกครั้ง`);
    }, provider);

  const withApple = () =>
    finish(async () => {
      try {
        const cred = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME] });
        if (!cred.identityToken) throw new Error('Apple ไม่ได้ส่งข้อมูลกลับมา');
        const given = [cred.fullName?.nickname || cred.fullName?.givenName].filter(Boolean).join(' ') || null;
        return authApi.apple(cred.identityToken, given);
      } catch (e) {
        if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
        throw e;
      }
    }, 'apple');

  const signOut = () => {
    const waiting = store.unsynced();
    Alert.alert(
      'ออกจากระบบ',
      waiting
        ? `มี ${waiting} บิลที่ยังส่งขึ้นบัญชีไม่ได้ ถ้าออกตอนนี้บิลนั้นจะหาย`
        : 'บิลจะหายจากเครื่องนี้ แต่ยังอยู่ในบัญชี เข้าระบบอีกครั้งก็กลับมา',
      [
        { text: 'ยกเลิก', style: 'cancel' },
        { text: 'ออกจากระบบ', style: 'destructive', onPress: () => void store.signOut().then(() => setName('')) },
      ],
    );
  };

  // เว็บยังไม่มีเข้าระบบ (ขั้นตอนกลับเข้าแอปทำไว้สำหรับมือถือ)
  const showLine = Platform.OS !== 'web' && providers?.line;
  const showGoogle = Platform.OS !== 'web' && providers?.google;
  const showApple = providers?.apple && appleReady;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
    <Header title="ชื่อและการเข้าระบบ" />
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 14 }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
        <Avatar name={clean || '?'} size={64} />
        <T style={{ fontSize: 20, fontWeight: '700' }}>เพื่อนจะเห็นคุณชื่ออะไรดี</T>
        <T style={{ color: C.muted, textAlign: 'center' }}>ใช้ตอนชวนเพื่อนหรือขอเข้าบิลของเพื่อน</T>
      </View>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="ชื่อเล่น"
        placeholderTextColor={C.muted}
        maxLength={40}
        autoFocus={!account}
        returnKeyType="done"
        onSubmitEditing={save}
        accessibilityLabel="ชื่อเล่น"
        style={{ ...INPUT_FONT, backgroundColor: C.surface, borderRadius: R.md, padding: 14, fontSize: 18, color: C.ink }}
      />
      <Button label={busy === 'save' ? 'กำลังบันทึก…' : 'บันทึก'} disabled={!clean || !!busy} onPress={save} />

      {account ? (
        <View style={{ marginTop: 10, backgroundColor: C.surface, borderRadius: R.md, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700' }}>เข้าระบบด้วย {PROVIDER_NAME[account.provider]} แล้ว</T>
            <T style={{ color: C.muted, fontSize: 13 }}>เปลี่ยนเครื่องบิลก็ไม่หาย</T>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ออกจากระบบ"
            onPress={signOut}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6 }}
          >
            <LogOut size={18} color={C.accentInk} />
            <T style={{ color: C.accentInk, fontWeight: '600' }}>ออก</T>
          </Pressable>
        </View>
      ) : showLine || showGoogle || showApple ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <T style={{ color: C.muted, textAlign: 'center' }}>เข้าระบบไว้ เปลี่ยนเครื่องบิลก็ไม่หาย</T>
          {showLine ? (
            <BrandButton label={busy === 'line' ? 'กำลังเข้า…' : 'เข้าด้วย LINE'} bg={BRAND.line} fg={BRAND.onLine} disabled={!!busy} onPress={() => withBrowser('line')} />
          ) : null}
          {showGoogle ? (
            <BrandButton
              label={busy === 'google' ? 'กำลังเข้า…' : 'เข้าด้วย Google'}
              bg={BRAND.google}
              fg={BRAND.onGoogle}
              border={BRAND.googleBorder}
              disabled={!!busy}
              onPress={() => withBrowser('google')}
            />
          ) : null}
          {showApple ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={R.md}
              style={{ height: 50, opacity: busy ? 0.5 : 1 }}
              onPress={() => (busy ? undefined : withApple())}
            />
          ) : null}
        </View>
      ) : null}

      {error ? <T style={{ color: C.danger }}>{error}</T> : null}

      <T style={{ marginTop: 'auto', color: C.muted, fontSize: 12, textAlign: 'center' }}>
        {`แอป ${APP_VERSION} (${APP_BUILT})`}
        {server === undefined ? '' : server === null ? '  เซิร์ฟเวอร์ติดต่อไม่ได้' : server === APP_VERSION ? '  เซิร์ฟเวอร์ตรงกัน' : `  เซิร์ฟเวอร์ ${server} ไม่ตรงกัน`}
      </T>
    </ScrollView>
    </SafeAreaView>
  );
}

function BrandButton({ label, bg, fg, border, disabled, onPress }: { label: string; bg: string; fg: string; border?: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 50,
        borderRadius: R.md,
        backgroundColor: bg,
        borderWidth: border ? 1 : 0,
        borderColor: border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      <T style={{ color: fg, fontWeight: '700', fontSize: 16 }}>{label}</T>
    </Pressable>
  );
}
