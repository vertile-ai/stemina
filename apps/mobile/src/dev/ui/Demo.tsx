// The gallery's frame for one component: its name in the UI library and the demo.
import { createContext, useContext, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { StageLook } from '@app/ui/motion';
import { Card, Title, Txt } from '@app/ui/native';
import { Stage } from '@app/ui/native/motion';

export function Family({ name, children }: { name: string; children: ReactNode }) {
  return (
    <View style={{ gap: 14 }}>
      <Title size={24}>{name}</Title>
      {children}
    </View>
  );
}

/** Changes as the gallery scrolls, so each demo can tell whether it is near the screen. */
export const ScrollStep = createContext(0);
/** Only the demos near the screen are mounted: dozens of running pictures at once would make every drag lag. */
function Near({ children }: { children: ReactNode }) {
  const step = useContext(ScrollStep);
  const { height } = useWindowDimensions();
  const box = useRef<ComponentRef<typeof View>>(null);
  const [near, setNear] = useState(true);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    if (size) box.current?.measureInWindow((_x, y, _w, h) => setNear(y < height + 300 && y + h > -300));
  }, [step, size, height]);
  return <View ref={box} style={near ? undefined : { height: size }} onLayout={(e) => { if (near) setSize(e.nativeEvent.layout.height); }}>{near && children}</View>;
}

/** `stage` shows the demo on its look's own background. With `screen` that background is a small screen: its title, then
 *  the demo at the top or bottom. */
export function Demo({ name, use, stage, screen, children }: { name: string; use?: string; stage?: StageLook; screen?: 'top' | 'bottom'; children: ReactNode }) {
  const place = screen === 'bottom' ? { minHeight: 280, paddingBottom: 30, justifyContent: 'space-between' } as const
    : screen === 'top' ? { minHeight: 220, paddingTop: 30, justifyContent: 'flex-start' } as const : { minHeight: 230, alignItems: 'center', justifyContent: 'center' } as const;
  return (
    <Card>
      <View style={{ gap: 10 }}>
        <View>
          <Txt size={16} weight="bold">{name}</Txt>
          {use ? <Txt size={14} color="ink2">{use}</Txt> : null}
        </View>
        <Near>{stage ? <Stage look={stage} style={{ borderRadius: 16, padding: 16, ...place }}>{children}</Stage> : children}</Near>
      </View>
    </Card>
  );
}
