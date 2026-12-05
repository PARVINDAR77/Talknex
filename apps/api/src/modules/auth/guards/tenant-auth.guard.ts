import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException
} from '@nestjs/common';
import { Request } from 'express';
import { UserRole } from '@talknex/shared';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';

export interface TenantContext {
  organizationId: string;
  userId: string;
  membershipRole: string;
}

@Injectable()
export class TenantAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const user = (request as any).user as AuthenticatedUser | undefined;

    if (!user?.id) {
      throw new UnauthorizedException('Authentication required');
    }

    if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.ADMIN) {
      throw new ForbiddenException(
        'Platform administrator sessions are isolated from customer workspaces. Sign in with a customer workspace account at /login.'
      );
    }

    const membership = await this.prisma.organizationMember.findFirst({
      where: {
        userId: user.id,
        ...(user.organizationId ? { organizationId: user.organizationId } : {})
      },
      include: { organization: true },
      orderBy: { createdAt: 'asc' }
    });

    if (!membership || !membership.organization) {
      throw new ForbiddenException('No active organization workspace membership found');
    }

    if (membership.organization.status === 'SUSPENDED') {
      throw new ForbiddenException('Workspace organization is suspended');
    }

    (request as any).tenant = {
      organizationId: membership.organizationId,
      userId: user.id,
      membershipRole: membership.role
    } satisfies TenantContext;

    return true;
  }
}
