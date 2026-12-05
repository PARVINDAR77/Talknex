import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AdminAuthController } from './admin-auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { TenantAuthGuard } from './guards/tenant-auth.guard';
import { InternalServiceGuard } from './guards/internal-service.guard';

@Global()
@Module({
  imports: [
    ConfigModule,
    JwtModule.register({})
  ],
  controllers: [AuthController, AdminAuthController],
  providers: [
    AuthService,
    JwtAuthGuard,
    CsrfGuard,
    TenantAuthGuard,
    InternalServiceGuard
  ],
  exports: [
    AuthService,
    JwtModule,
    JwtAuthGuard,
    CsrfGuard,
    TenantAuthGuard,
    InternalServiceGuard
  ]
})
export class AuthModule {}
