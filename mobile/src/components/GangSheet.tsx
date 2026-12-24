/** แผ่นถามเรื่องแก๊งหลังกด "เรียบร้อย" ในหน้าใครมาบ้าง (ถามเมื่อไหร่ดูที่ gangAsk.ts) */
import { useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { newId } from '@bill/shared';
import type { GangAsk } from '../gangAsk';
import { INPUT_FONT } from '../fonts';
import { useKeyboardLift } from '../keyboard';
import { useStore } from '../store';
import { C, R } from '../theme';
import { Button, T } from './ui';

const NAMES = ['ออฟฟิศ', 'เพื่อนมัธยม', 'เพื่อนมหาลัย', 'ครอบครัว'];

export function GangSheet({ ask, people, onDone }: { ask: GangAsk | null; people: string[]; onDone: () => void }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const lift = useKeyboardLift();
  const [picked, setPicked] = useState<string | null>(null);
  const [own, setOwn] = useState<string | null>(null);
  const used = new Set(store.gangs.map((g) => g.name.trim()));
  const name = (own ?? picked ?? '').trim();

  const finish = () => {
    if (ask) store.markGangAsked(ask.key);
    onDone();
  };
  const save = () => {
    if (!ask) return;
    if (ask.kind === 'add') store.saveGang({ ...ask.gang, members: [...ask.gang.members, ...ask.newcomers] });
    else store.saveGang({ id: newId('g'), name, members: people });
    finish();
  };

  const Tag = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress} style={{ minHeight: 44, justifyContent: 'center', borderRadius: R.pill, paddingHorizontal: 16, backgroundColor: on ? C.strong : C.soft }}>
      <T style={{ color: on ? C.onStrong : C.ink }}>{label}</T>
    </Pressable>
  );

  return (
    <Modal visible={!!ask} transparent animationType="slide" onRequestClose={finish}>
      <View style={{ flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' }}>
        <View accessibilityViewIsModal style={{ backgroundColor: C.surface, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, padding: 20, paddingTop: 24, paddingBottom: Math.max(insets.bottom, 16) + 8 + lift, gap: 16 }}>
          <View style={{ gap: 2 }}>
            <T style={{ fontSize: 22, fontWeight: '500' }}>{ask?.kind === 'add' ? `เพิ่ม ${ask.newcomers.join(', ')} เข้าแก๊ง${ask.gang.name}ไหม?` : 'จำกลุ่มนี้ไว้ไหม?'}</T>
            <T style={{ color: C.muted, fontSize: 14 }}>{ask?.kind === 'add' ? 'คราวหน้าแตะแก๊งนี้จะได้ครบทุกคน' : `คราวหน้าแตะทีเดียวได้ครบ ${people.length} คน`}</T>
          </View>
          {ask?.kind === 'new' ? (
            <>
              <View accessibilityRole="radiogroup" accessibilityLabel="ชื่อแก๊ง" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {NAMES.filter((n) => !used.has(n)).map((n) => (
                  <Tag
                    key={n}
                    label={n}
                    on={own === null && picked === n}
                    onPress={() => {
                      setOwn(null);
                      setPicked(n);
                    }}
                  />
                ))}
                <Tag label="ตั้งเอง" on={own !== null} onPress={() => setOwn((o) => o ?? '')} />
              </View>
              {own !== null ? (
                <TextInput
                  value={own}
                  onChangeText={setOwn}
                  autoFocus
                  maxLength={40}
                  placeholder="ชื่อแก๊ง"
                  placeholderTextColor={C.muted}
                  accessibilityLabel="ชื่อแก๊ง"
                  style={{ ...INPUT_FONT, backgroundColor: C.soft, borderRadius: 14, paddingHorizontal: 14, minHeight: 48, fontSize: 16, color: C.ink }}
                />
              ) : null}
            </>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button kind="secondary" label="ไม่ต้อง" style={{ width: 110 }} onPress={finish} />
            <Button label={ask?.kind === 'add' ? 'เพิ่มเลย' : name ? 'จำไว้เลย' : 'เลือกชื่อก่อน'} disabled={ask?.kind === 'new' && !name} style={{ flex: 1 }} onPress={save} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
