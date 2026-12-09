/**
 * How far the on-screen keyboard reaches up into the screen, for things pinned to the bottom (นังหนู กับบับเบิล).
 * Expo apps draw edge to edge, so the window doesn't shrink for the keyboard: anything with `bottom: x` sits under it
 * unless it moves up by this much. 0 when the keyboard is closed.
 */
import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useKeyboardLift(): number {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    // iOS: move together with the keyboard; Android only has the "did" events
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(show, (e) => setHeight(e.endCoordinates.height));
    const b = Keyboard.addListener(hide, () => setHeight(0));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  // the screen's own bottom inset (home bar) is already under the keyboard
  return height ? Math.max(0, height - insets.bottom) : 0;
}
