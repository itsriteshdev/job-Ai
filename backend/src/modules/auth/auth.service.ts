import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';
import { ApiError } from '../../utils/apiError';
import { generateCsrfToken, generateSecureToken, hashToken } from '../../utils/crypto';
import { signAccessToken } from '../../utils/jwt';
import { hashPassword, verifyPassword } from '../../utils/password';
import { buildWorkspaceSlug } from '../../utils/slug';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from './auth.schema';
import type {
  AuthSessionResult,
  AuthTenantDTO,
  CurrentUserResponse,
  RefreshTokenMetadata,
} from './auth.types';

const DAY_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

export class AuthService {
  constructor(private readonly prisma: PrismaClient) {}

  private computeRefreshExpiry(rememberMe: boolean): Date {
    const env = getEnv();
    const days = rememberMe
      ? env.REFRESH_TOKEN_REMEMBER_TTL_DAYS
      : env.REFRESH_TOKEN_TTL_DAYS;
    return new Date(Date.now() + days * DAY_MS);
  }

  private async issueSessionTokens(
    userId: string,
    user: { id: string; name: string; email: string; createdAt: Date },
    tenant: AuthTenantDTO,
    rememberMe: boolean,
    metadata: RefreshTokenMetadata,
    existingFamilyId?: string
  ): Promise<AuthSessionResult> {
    const rawRefreshToken = generateSecureToken(48);
    const tokenHash = hashToken(rawRefreshToken);
    const expiresAt = this.computeRefreshExpiry(rememberMe);
    const familyId = existingFamilyId ?? crypto.randomUUID();

    await this.prisma.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash,
        expiresAt,
        rememberMe,
        userAgent: metadata.userAgent?.slice(0, 255) ?? null,
        ipAddress: metadata.ipAddress?.slice(0, 64) ?? null,
      },
    });

    const accessToken = signAccessToken({
      sub: userId,
      tid: tenant.id,
      role: tenant.role,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      refreshTokenExpiresAt: expiresAt,
      rememberMe,
      csrfToken: generateCsrfToken(),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },
      tenant,
    };
  }

  async register(
    input: RegisterInput,
    metadata: RefreshTokenMetadata
  ): Promise<AuthSessionResult> {
    const normalizedEmail = input.email.toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      throw ApiError.conflict(
        'An account with this email address already exists.',
        'EMAIL_ALREADY_EXISTS'
      );
    }

    const passwordHash = await hashPassword(input.password);
    const firstName = input.name.trim().split(/\s+/)[0] || 'Personal';
    const workspaceName = `${firstName}'s Workspace`;
    const workspaceSlug = buildWorkspaceSlug(workspaceName);

    const { user, tenant } = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          name: input.name.trim(),
          email: normalizedEmail,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
        },
      });

      const createdTenant = await tx.tenant.create({
        data: {
          name: workspaceName,
          slug: workspaceSlug,
          isPersonal: true,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          isPersonal: true,
        },
      });

      const membership = await tx.tenantMember.create({
        data: {
          userId: createdUser.id,
          tenantId: createdTenant.id,
          role: 'OWNER',
        },
        select: {
          role: true,
        },
      });

      await tx.userProfile.create({
        data: {
          userId: createdUser.id,
        },
      });

      await tx.candidateProfile.create({
        data: {
          userId: createdUser.id,
          tenantId: createdTenant.id,
        },
      });

      await tx.notificationPreference.create({
        data: {
          userId: createdUser.id,
        },
      });

      await tx.privacySetting.create({
        data: {
          userId: createdUser.id,
        },
      });

      return {
        user: createdUser,
        tenant: {
          ...createdTenant,
          role: membership.role,
        },
      };
    }, { maxWait: 10_000, timeout: 20_000 });

    return this.issueSessionTokens(user.id, user, tenant, false, metadata);
  }

  async login(
    input: LoginInput,
    metadata: RefreshTokenMetadata
  ): Promise<AuthSessionResult> {
    const normalizedEmail = input.email.toLowerCase();

    const userRecord = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        memberships: {
          include: {
            tenant: {
              select: {
                id: true,
                name: true,
                slug: true,
                isPersonal: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    // Always verify against a bcrypt hash or reject cleanly with identical message
    if (!userRecord) {
      throw ApiError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const passwordValid = await verifyPassword(input.password, userRecord.passwordHash);
    if (!passwordValid) {
      throw ApiError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const defaultMembership =
      userRecord.memberships.find((m) => m.tenant.isPersonal) ??
      userRecord.memberships[0];

    if (!defaultMembership) {
      throw ApiError.forbidden(
        'No workspace membership found for this account.',
        'NO_WORKSPACE_MEMBERSHIP'
      );
    }

    const tenant: AuthTenantDTO = {
      id: defaultMembership.tenant.id,
      name: defaultMembership.tenant.name,
      slug: defaultMembership.tenant.slug,
      isPersonal: defaultMembership.tenant.isPersonal,
      role: defaultMembership.role,
    };

    return this.issueSessionTokens(
      userRecord.id,
      userRecord,
      tenant,
      input.rememberMe,
      metadata
    );
  }

  async refresh(
    rawRefreshToken: string | undefined,
    metadata: RefreshTokenMetadata
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw ApiError.unauthorized('Refresh token is missing.', 'MISSING_REFRESH_TOKEN');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
            memberships: {
              include: {
                tenant: {
                  select: {
                    id: true,
                    name: true,
                    slug: true,
                    isPersonal: true,
                  },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    if (!storedToken) {
      throw ApiError.unauthorized('Invalid refresh token.', 'INVALID_REFRESH_TOKEN');
    }

    // Reuse detection: if an already-revoked refresh token is presented, revoke the entire family.
    if (storedToken.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: {
          familyId: storedToken.familyId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
      logger.warn('Refresh token reuse detected; family revoked', {
        userId: storedToken.userId,
        familyId: storedToken.familyId,
      });
      throw ApiError.unauthorized(
        'Refresh token has been revoked. Please sign in again.',
        'REFRESH_TOKEN_REUSED'
      );
    }

    if (storedToken.expiresAt.getTime() <= Date.now()) {
      await this.prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: { revokedAt: new Date() },
      });
      throw ApiError.unauthorized(
        'Refresh token has expired. Please sign in again.',
        'REFRESH_TOKEN_EXPIRED'
      );
    }

    const defaultMembership =
      storedToken.user.memberships.find((m) => m.tenant.isPersonal) ??
      storedToken.user.memberships[0];

    if (!defaultMembership) {
      throw ApiError.forbidden('No workspace membership found.', 'NO_WORKSPACE_MEMBERSHIP');
    }

    const nextRawToken = generateSecureToken(48);
    const nextTokenHash = hashToken(nextRawToken);
    const nextExpiresAt = this.computeRefreshExpiry(storedToken.rememberMe);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: storedToken.id },
        data: {
          revokedAt: new Date(),
          replacedByTokenHash: nextTokenHash,
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: storedToken.userId,
          familyId: storedToken.familyId,
          tokenHash: nextTokenHash,
          expiresAt: nextExpiresAt,
          rememberMe: storedToken.rememberMe,
          userAgent: metadata.userAgent?.slice(0, 255) ?? null,
          ipAddress: metadata.ipAddress?.slice(0, 64) ?? null,
        },
      });
    });

    const tenant: AuthTenantDTO = {
      id: defaultMembership.tenant.id,
      name: defaultMembership.tenant.name,
      slug: defaultMembership.tenant.slug,
      isPersonal: defaultMembership.tenant.isPersonal,
      role: defaultMembership.role,
    };

    const accessToken = signAccessToken({
      sub: storedToken.user.id,
      tid: tenant.id,
      role: tenant.role,
    });

    return {
      accessToken,
      refreshToken: nextRawToken,
      refreshTokenExpiresAt: nextExpiresAt,
      rememberMe: storedToken.rememberMe,
      csrfToken: generateCsrfToken(),
      user: {
        id: storedToken.user.id,
        name: storedToken.user.name,
        email: storedToken.user.email,
        createdAt: storedToken.user.createdAt,
      },
      tenant,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, revokedAt: true },
    });

    if (existing && !existing.revokedAt) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
    }
  }

  async getCurrentUser(userId: string, activeTenantId: string): Promise<CurrentUserResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        memberships: {
          include: {
            tenant: {
              select: {
                id: true,
                name: true,
                slug: true,
                isPersonal: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user) {
      throw ApiError.unauthorized('Account not found.', 'USER_NOT_FOUND');
    }

    const workspaces: AuthTenantDTO[] = user.memberships.map((membership) => ({
      id: membership.tenant.id,
      name: membership.tenant.name,
      slug: membership.tenant.slug,
      isPersonal: membership.tenant.isPersonal,
      role: membership.role,
    }));

    const activeTenant = workspaces.find((w) => w.id === activeTenantId) ?? workspaces[0];
    if (!activeTenant) {
      throw ApiError.forbidden('No workspace membership found.', 'NO_WORKSPACE_MEMBERSHIP');
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },
      tenant: activeTenant,
      workspaces,
    };
  }

  async requestPasswordReset(input: ForgotPasswordInput): Promise<{ message: string; tokenIssued: boolean }> {
    const normalizedEmail = input.email.toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    // Always return the same generic message to prevent email enumeration
    const genericMessage =
      'If an account exists for that email address, a password reset link has been prepared. Email delivery will be enabled in a future phase.';

    if (!user) {
      return { message: genericMessage, tokenIssued: false };
    }

    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    if (getEnv().NODE_ENV === 'development') {
      logger.info('Password reset token created (email delivery disabled in Phase 1)', {
        userId: user.id,
        expiresAt: expiresAt.toISOString(),
      });
    }

    return { message: genericMessage, tokenIssued: true };
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const tokenHash = hashToken(input.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw ApiError.badRequest(
        'This password reset token is invalid or has expired.',
        undefined,
        'INVALID_RESET_TOKEN'
      );
    }

    const newPasswordHash = await hashPassword(input.password);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash: newPasswordHash },
      });

      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });

      await tx.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      throw ApiError.notFound('User account not found.');
    }

    const matches = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!matches) {
      throw ApiError.badRequest(
        'Your current password is incorrect.',
        [{ field: 'currentPassword', message: 'Current password is incorrect' }],
        'INCORRECT_PASSWORD'
      );
    }

    const newPasswordHash = await hashPassword(input.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newPasswordHash },
      });

      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }
}
