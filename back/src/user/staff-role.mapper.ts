import type { StaffRole } from '@web-temps-reel/shared';
import { Role } from '../../generated/prisma/client';

const ROLE_TO_DB: Record<StaffRole, Role> = {
  waiter: Role.WAITER,
  cook: Role.COOK,
};

const ROLE_FROM_DB: Partial<Record<Role, StaffRole>> = {
  [Role.WAITER]: 'waiter',
  [Role.COOK]: 'cook',
};

/** Rôles en base correspondant au personnel (serveurs, cuisiniers). */
export const STAFF_ROLES_IN_DB: Role[] = Object.values(ROLE_TO_DB);

export function staffRoleToDb(role: StaffRole): Role {
  return ROLE_TO_DB[role];
}

export function staffRoleFromDb(role: Role): StaffRole | null {
  return ROLE_FROM_DB[role] ?? null;
}
