// Wrap what a finger drags (a knob, a slider, a wheel) so the page under it stays still. React Native's own responder
// cannot do this on iOS: there it only stops scroll views inside the dragged view, never the one around it. An empty native
// pan starts with the touch and shuts the scroll view out, while the touches still reach the child's responder handlers.
import type { ReactElement } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';

export function HoldTouch({ children, enabled = true, sideways, style }: {
  /** One view, the one with the responder handlers. */
  children: ReactElement;
  enabled?: boolean;
  /** For what is dragged left and right: an up or down swipe that starts on it still scrolls the page, and the child then
   *  gets `onResponderTerminate`, where it must undo what the touch began. */
  sideways?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const pan = usePanGesture({
    minDistance: sideways ? undefined : 0, activeOffsetX: sideways ? [-6, 6] : undefined, failOffsetY: sideways ? [-8, 8] : undefined,
    cancelsJSResponder: false, enabled, runOnJS: true,
  });
  return (
    // `flex: 0` undoes the root view's default of filling its parent.
    <GestureHandlerRootView style={[{ flex: 0 }, style]}>
      <GestureDetector gesture={pan}>{children}</GestureDetector>
    </GestureHandlerRootView>
  );
}
