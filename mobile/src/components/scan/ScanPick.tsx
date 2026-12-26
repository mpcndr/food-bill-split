import { ActivityIndicator, Image, View } from 'react-native';
import { Archive, Camera, Image as ImageIcon, RotateCcw } from 'lucide-react-native';
import { C, R } from '../../theme';
import { Button } from '../ui';
import { useScan } from './ScanContext';

/** ขั้นแรก: ถ่ายหรือเลือกรูป และระหว่างรอหนูอ่าน */
export function ScanPick() {
  const { uri, reading, error, canKeep, retry, keepForLater, reshoot, pickLibrary } = useScan();
  return (
    <View style={{ flex: 1, padding: 16, gap: 14 }}>
      <View style={{ flex: 1, borderRadius: R.xl, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%', opacity: reading ? 0.5 : 1 }} resizeMode="contain" /> : <Camera size={56} color={C.dim} />}
        {reading ? <ActivityIndicator size="large" color={C.accent} style={{ position: 'absolute' }} /> : null}
      </View>
      {reading || (error && canKeep) ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {error && retry ? <Button kind="secondary" style={{ flex: 1 }} label="อ่านอีกครั้ง" icon={<RotateCcw size={20} />} onPress={retry} /> : null}
          <Button kind="ink" style={{ flex: 1 }} label="เก็บไว้ก่อน" icon={<Archive size={20} />} onPress={keepForLater} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 90 }}>
        <Button style={{ flex: 1 }} label="ถ่ายรูป" icon={<Camera size={20} />} disabled={reading} onPress={reshoot} />
        <Button kind="secondary" style={{ flex: 1 }} label="คลังรูป" icon={<ImageIcon size={20} />} disabled={reading} onPress={() => void pickLibrary()} />
      </View>
    </View>
  );
}
