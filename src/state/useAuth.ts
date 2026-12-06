import { useContext } from 'react';
import { AuthContext } from './AuthContext';

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** For screens behind a role guard, where a user is guaranteed. */
export function useSessionUser() {
  const { user } = useAuth();
  if (!user) throw new Error('useSessionUser called without an active session');
  return user;
}
