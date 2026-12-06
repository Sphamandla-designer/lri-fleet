import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { SessionUser } from '@/domain/types';
import { demoSignIn, type SignInInput } from '@/services/auth/demoAuth';
import { AuthContext, type AuthContextValue } from './AuthContext';

const STORAGE_KEY = 'lri-fleet:demo-session';

function restoreSession(): SessionUser | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionUser;
    if ((parsed.role === 'manager' || parsed.role === 'driver') && parsed.authMode === 'demo') return parsed;
  } catch {
    /* ignore corrupt session */
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(restoreSession);
  const queryClient = useQueryClient();

  const signIn = useCallback(async (input: SignInInput) => {
    const next = await demoSignIn(input);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setUser(next);
    return next;
  }, []);

  const signOut = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => ({ user, signIn, signOut }), [user, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
