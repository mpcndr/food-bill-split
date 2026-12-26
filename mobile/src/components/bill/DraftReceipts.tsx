import { Image, Pressable, View } from 'react-native';
import { Archive, Trash2 } from 'lucide-react-native';
import { formatDateTime } from '@bill/shared';
import { useBillNav } from '../../bill/useBillNav';
import { useOpenBill } from '../../bill/useOpenBill';
import { useStore } from '../../store';
import { C, R, shadow } from '../../theme';
import { IconButton, T } from '../ui';

/** ใบเสร็จที่ถ่ายเก็บไว้ ยังไม่ได้เอาเข้าบิล */
export function DraftReceipts() {
  const { bill, closed } = useOpenBill();
  const { go } = useBillNav();
  const store = useStore();
  const drafts = Object.values(store.drafts).filter((d) => d.billId === bill.id).sort((a, b) => a.createdAt - b.createdAt);
  if (!drafts.length || closed) return null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Archive size={16} color={C.muted} />
        <T style={{ color: C.muted, fontSize: 13 }}>ใบเสร็จที่ถ่ายเก็บไว้ {drafts.length} ใบ แตะเพื่อตรวจแล้วเอาเข้าบิล</T>
      </View>
      {drafts.map((d) => {
        const state = d.review ? `อ่านแล้ว ${d.review.items.length} รายการ` : 'ยังไม่ได้อ่าน';
        return (
          <Pressable
            key={d.id}
            accessibilityRole="button"
            accessibilityLabel={`ใบเสร็จที่เก็บไว้ ${state}`}
            onPress={() => go('scan', { draft: d.id })}
            style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: R.md, padding: 10 }, shadow]}
          >
            <Image source={{ uri: d.photo }} style={{ width: 48, height: 64, borderRadius: 8, backgroundColor: C.soft }} />
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '600' }}>{state}</T>
              <T style={{ color: C.muted, fontSize: 12 }}>เก็บไว้ {formatDateTime(new Date(d.createdAt))}</T>
            </View>
            <IconButton label="ลบรูปที่เก็บไว้" onPress={() => store.removeDraft(d.id)} size={40} bg={C.surface}>
              <Trash2 size={18} color={C.muted} />
            </IconButton>
          </Pressable>
        );
      })}
    </View>
  );
}
