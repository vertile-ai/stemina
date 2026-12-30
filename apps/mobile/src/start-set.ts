// Start a practice set (POST /api/practice/sessions), seed its query (the web's key) and open it full screen.
// Shared by the Practice tab, Home, the concept sheet, the lesson finish and the results screen.
import type { PracticeSessionView, StartPracticeInput } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { api } from './auth';

/** `replace` swaps the current screen for the set (results, lesson finish); `dismiss` closes a sheet first. */
export function useStartSet({ replace, dismiss }: { replace?: boolean; dismiss?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StartPracticeInput) => api<PracticeSessionView>('/api/practice/sessions', { body: input }),
    onSuccess: (v) => {
      qc.setQueryData(['practice', 'sessions', v.id], v);
      void qc.invalidateQueries({ queryKey: ['practice'], exact: true });
      const to = { pathname: '/set/[id]' as const, params: { id: v.id } };
      if (dismiss) router.back();
      if (replace) router.replace(to);
      else router.push(to);
    },
  });
}

/** Practise one concept: its course is the first segment of the concept id ('chemistry/…'). */
export const conceptSet = (conceptId: string): StartPracticeInput => ({ courseId: conceptId.split('/')[0], conceptId, mode: 'concept' });
