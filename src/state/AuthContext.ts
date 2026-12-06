import { createContext } from 'react';
import type { SessionUser } from '@/domain/types';
import type { SignInInput } from '@/services/auth/demoAuth';

export interface AuthContextValue {
  user: SessionUser | null;
  signIn(input: SignInInput): Promise<SessionUser>;
  signOut(): void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
