import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from './permissions.decorator';
import { AdminUserSession } from './admin-auth.guard';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  private matchesPermission(granted: string[], required: string): boolean {
    if (granted.includes('*') || granted.includes(required)) {
      return true;
    }
    const [namespace] = required.split('.');
    if (namespace && granted.includes(`${namespace}.*`)) {
      return true;
    }
    return false;
  }

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass()
    ]);

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const adminUser = request.adminUser as AdminUserSession | undefined;

    if (!adminUser) {
      throw new ForbiddenException('Admin user not authenticated');
    }

    if (
      adminUser.permissions.includes('*') ||
      adminUser.adminRole === 'SUPER_ADMIN'
    ) {
      return true;
    }

    const hasPermission = requiredPermissions.every((perm) =>
      this.matchesPermission(adminUser.permissions, perm)
    );

    if (!hasPermission) {
      throw new ForbiddenException('Insufficient administrative permissions');
    }

    return true;
  }
}
