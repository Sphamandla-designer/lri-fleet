import { describeError } from '@/services/api/errors';
import { useAcknowledgeAlert } from '@/services/queries';
import { useSessionUser } from '@/state/useAuth';

/** Wraps the acknowledge mutation with per-alert pending and error state. */
export function useAlertAcknowledge() {
  const user = useSessionUser();
  const mutation = useAcknowledgeAlert(user);
  const pendingId = mutation.isPending ? mutation.variables : undefined;
  const errorFor = (id: string) =>
    mutation.isError && mutation.variables === id ? describeError(mutation.error) : null;
  return {
    acknowledge: (id: string) => mutation.mutate(id),
    isAcknowledging: (id: string) => pendingId === id,
    errorFor,
  };
}
