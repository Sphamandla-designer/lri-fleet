import type { UserRole } from '@/domain/types';

export const ROLE_HOME: Record<UserRole, string> = {
  manager: '/manager',
  driver: '/driver',
};
