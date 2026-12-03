import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException
} from '@nestjs/common';
import { Request } from 'express';
import { AdminRoleType, UserRole } from '@talknex/shared';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';

export interface AdminUserSession {
  id: string;
  email: string;
  name: string;
  role: string;
  adminRole: AdminRoleType;
  permissions: string[];
}

export const ADMIN_ROLE_PERMISSIONS: Record<AdminRoleType, string[]> = {
  [AdminRoleType.SUPER_ADMIN]: ['*'],
  [AdminRoleType.PLATFORM_ADMIN]: [
    'overview.*',
    'organizations.*',
    'users.*',
    'leads.*',
    'pricing.*',
    'cms.*',
    'providers.*',
    'telephony.*',
    'audit.*',
    'system.*',
    'settings.*'
  ],
  [AdminRoleType.FINANCE_ADMIN]: [
    'overview.read',
    'billing.*',
    'pricing.read',
    'organizations.read',
    'audit.read'
  ],
  [AdminRoleType.TECHNICAL_ADMIN]: [
    'overview.read',
    'providers.*',
    'telephony.*',
    'system.*',
    'audit.read'
  ],
  [AdminRoleType.SUPPORT_ADMIN]: [
    'overview.read',
    'organizations.read',
    'users.read',
    'leads.*',
    'audit.read'
  ],
  [AdminRoleType.CONTENT_ADMIN]: ['overview.read', 'cms.*'],
  [AdminRoleType.COMPLIANCE_ADMIN]: [
    'overview.read',
    'audit.read',
    'leads.read',
    'organizations.read'
  ],
  [AdminRoleType.READONLY_AUDITOR]: [
    'overview.read',
    'organizations.read',
    'users.read',
    'billing.read',
    'pricing.read',
    'providers.read',
    'telephony.read',
    'leads.read',
    'cms.read',
    'audit.read',
    'system.read',
    'settings.read'
  ]
};

@Injectable()
export class AdminAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const user = (request as any).user as AuthenticatedUser | undefined;

    if (!user?.id) {
      throw new UnauthorizedException('Admin authentication required');
    }

    if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Administrative role required');
    }

    const adminRole = user.adminRole as AdminRoleType | null;
    if (!adminRole || !ADMIN_ROLE_PERMISSIONS[adminRole]) {
      throw new ForbiddenException('Valid administrative role assignment required');
    }

    (request as any).adminUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      adminRole,
      permissions: ADMIN_ROLE_PERMISSIONS[adminRole]
    } satisfies AdminUserSession;

    return true;
  }
}
