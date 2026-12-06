/**
 * DEMO AUTHENTICATION — NOT SECURE.
 *
 * Credentials are hard-coded and checked in the browser. This exists only so
 * the prototype can demonstrate role-based routing. Replace with a real
 * identity provider before any production use.
 */
import type { SessionUser, UserRole } from '@/domain/types';
import { ApiError } from '../api/errors';

export interface DemoAccount {
  email: string;
  password: string;
  user: SessionUser;
}

export const DEMO_ACCOUNTS: Record<UserRole, DemoAccount> = {
  manager: {
    email: 'manager@demo.lri.test',
    password: 'demo1234',
    user: { id: 'u-manager-demo', displayName: 'Demo Fleet Manager', role: 'manager', authMode: 'demo' },
  },
  driver: {
    email: 'driver@demo.lri.test',
    password: 'demo1234',
    user: { id: 'u-driver-demo', displayName: 'Sipho Ndlovu', role: 'driver', driverId: 'dr-01', authMode: 'demo' },
  },
};

export interface SignInInput {
  role: UserRole;
  email: string;
  password: string;
}

export async function demoSignIn({ role, email, password }: SignInInput): Promise<SessionUser> {
  await new Promise((r) => setTimeout(r, 400));
  const account = DEMO_ACCOUNTS[role];
  if (email.trim().toLowerCase() !== account.email || password !== account.password) {
    throw new ApiError('Those details don’t match the demo account for this role.', {
      status: 401,
      retryable: false,
    });
  }
  return { ...account.user };
}
