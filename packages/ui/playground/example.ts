import type { ReactNode } from 'react';
import type { StageLook } from '../src/motion';

// Reference IDs make related designs discoverable even when they share a control. `stage` is the look's own background.
export function sample(ids: string, name: string, view: ReactNode, hint = '', stage?: StageLook, wide = false) {
  return { ids, name, view, hint, stage, wide };
}
export type Collection = Record<string, ReturnType<typeof sample>[]>;
