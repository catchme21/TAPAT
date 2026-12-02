import { SetMetadata } from '@nestjs/common';
import { userRole } from '../db/schema';

export type UserRole = (typeof userRole.enumValues)[number];

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

// System Administrator and Dean are the same level.
export const ADMIN_ROLES: UserRole[] = ['system_admin', 'admin_dean'];