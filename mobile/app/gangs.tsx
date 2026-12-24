/**
 * แก๊งเพื่อน (V7MeGangs ใน canvas): รายชื่อแก๊ง ใช้ไปกี่บิล แตะดินสอเพื่อแก้ (gang.tsx) หรือตั้งแก๊งใหม่
 */
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pencil, Plus } from 'lucide-react-native';
import { useStore, type Gang } from '../src/store';
import { Header, T } from '../src/components/ui';
import { C, R, shadow, tintFor } from '../src/theme';
import type { Bill } from '@bill/shared';

const norm = (s: string) => s.trim().toLowerCase();

/** bills that have every member of the gang */
function usedIn(gang: Gang, bills: Bill[]): number {
  const want = gang.members.map(norm);
  return bills.filter((b) => {
    const names = new Set(b.people.map((p) => norm(p.name)));
    return want.length > 0 && want.every((n) => names.has(n));
  }).length;
}

export default function Gangs() {
  const store = useStore();
  const gangs = store.gangs ?? [];
  const bills = Object.values(store.bills);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="แก๊งเพื่อน" right={gangs.length ? <T style={{ color: C.muted, fontSize: 13 }}>{`${gangs.length} แก๊ง`}</T> : undefined} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 12, gap: 12 }}>
        <T style={{ color: C.muted, fontSize: 13, fontWeight: '300' }}>ตอนใส่คนในบิล แตะชื่อแก๊งทีเดียวได้ทุกคน</T>

        {gangs.map((g) => (
          <View key={g.id} style={[{ backgroundColor: C.surface, borderRadius: R.md, paddingVertical: 12, paddingLeft: 14, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow]}>
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <T style={{ fontSize: 16, fontWeight: '500' }} numberOfLines={1}>
                  {g.name}
                </T>
                <T style={{ fontSize: 12, fontWeight: '300', color: C.muted }}>{`${g.members.length} คน · ใช้ ${usedIn(g, bills)} บิล`}</T>
              </View>
              <View style={{ flexDirection: 'row' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {g.members.slice(0, 6).map((m, i) => (
                  <View key={`${m}-${i}`} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: tintFor(m), marginLeft: i ? -6 : 0, borderWidth: 2, borderColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ fontSize: 12, fontWeight: '500' }}>{m.slice(0, 1)}</T>
                  </View>
                ))}
              </View>
              <T style={{ fontSize: 12, fontWeight: '300', color: C.muted }} numberOfLines={1}>
                {g.members.join(', ')}
              </T>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`แก้แก๊ง ${g.name}`} onPress={() => router.push({ pathname: '/gang', params: { id: g.id } })} style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Pencil size={18} color={C.ink} />
            </Pressable>
          </View>
        ))}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/gang')}
          style={{ minHeight: 52, borderRadius: R.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <Plus size={18} color={C.ink} />
          <T>ตั้งแก๊งใหม่</T>
        </Pressable>
        <T style={{ fontSize: 12, fontWeight: '300', color: C.muted, textAlign: 'center' }}>
          {gangs.length ? 'แตะดินสอเพื่อเปลี่ยนชื่อ เพิ่มหรือเอาคนออก หรือลบแก๊ง บิลเก่าไม่เปลี่ยน' : 'หรือใส่คนในบิลก่อน แล้วแอปจะถามให้ว่าจำเป็นแก๊งไหม'}
        </T>
      </ScrollView>
    </SafeAreaView>
  );
}
