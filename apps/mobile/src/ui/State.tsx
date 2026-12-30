// Loading, error and empty states for screens and cards, as raised cards of the redesign.
import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '../auth';
import { useTheme } from '../theme';
import { Button, useLift, Icon, Txt } from '@app/ui/native';
import { Loader } from '@app/ui/native/motion';
import type { SubjectArea } from '@app/shared';
import { AREA_LOADER, nextArea } from '../subject-motion';

/** The subject's own loader; pages with no one subject leave `area` out and get the four in turn. */
export function Loading({ label = 'Loading', area }: { label?: string; area?: SubjectArea }) {
  const [any] = useState(nextArea);
  return <Loader bare={label === 'Loading'} look={AREA_LOADER[area ?? any]} label={label} style={{ flexGrow: 1, minHeight: 160, justifyContent: 'center' }} />;
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const { c } = useTheme();
  const lift = useLift();
  // A 404 will not fix itself, so it gets no "Try again".
  const notFound = error instanceof ApiError && error.status === 404;
  const msg = (error as Error)?.message || 'Something went wrong.';
  return (
    <View accessibilityRole="alert" style={[{ alignItems: 'center', gap: 12, padding: 22, borderRadius: 22, backgroundColor: c.surface }, lift]}>
      <Icon name="error" color="weak" size={32} />
      <Txt size={15} weight="semibold" color="ink2" style={{ textAlign: 'center' }}>{msg}</Txt>
      {retry && !notFound && <Button title="Try again" variant="secondary" size="md" icon="refresh" onPress={retry} style={{ alignSelf: 'stretch' }} />}
    </View>
  );
}

export function Empty({ icon = 'inbox', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  const { c } = useTheme();
  const lift = useLift();
  return (
    <View style={[{ alignItems: 'center', gap: 8, padding: 22, borderRadius: 22, backgroundColor: c.surface }, lift]}>
      <Icon name={icon} size={32} color="brandInk" />
      <Txt size={16} weight="bold" style={{ textAlign: 'center' }}>{title}</Txt>
      {children ? <Txt size={14} color="ink2" style={{ textAlign: 'center' }}>{children}</Txt> : null}
    </View>
  );
}
