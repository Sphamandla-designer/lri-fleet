import { startTransition } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/state/useAuth';

/**
 * Signs out and returns to role selection. Both updates share one transition
 * so route guards never see the signed-out state on the old route.
 */
export function useSignOut() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return () =>
    startTransition(() => {
      signOut();
      navigate('/welcome', { replace: true });
    });
}
