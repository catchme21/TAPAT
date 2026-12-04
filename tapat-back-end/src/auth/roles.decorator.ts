import { SetMetadata } from '@nestjs/common';
import { userRole } from '../db/schema';

export type UserRole = (typeof userRole.enumValues)[number];

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

// System Administrator: manages accounts and roles only.
export const ACCOUNT_ROLES: UserRole[] = ['system_admin'];
// Department Administrator/Dean: project review, TCS, audit trail and reports. Cannot manage users.
export const DEAN_ROLES: UserRole[] = ['admin_dean'];
// Everyone who works with the transparency data. The System Administrator is not part of it.
export const TRANSPARENCY_ROLES: UserRole[] = ['student', 'instructor', 'officer', 'admin_dean'];
