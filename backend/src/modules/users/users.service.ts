import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import { verifyPassword } from '../../utils/password';
import type {
  DeleteAccountInput,
  UpdatePrivacySettingsInput,
} from './users.schema';
import type { PrivacySettingsDTO } from './users.types';

export class UsersService {
  constructor(private readonly prisma: PrismaClient) {}

  async getPrivacySettings(userId: string): Promise<PrivacySettingsDTO> {
    const existing = await this.prisma.privacySetting.findUnique({
      where: { userId },
      select: {
        profileVisibility: true,
        allowAnalytics: true,
        updatedAt: true,
      },
    });

    if (existing) {
      return existing;
    }

    return this.prisma.privacySetting.create({
      data: { userId },
      select: {
        profileVisibility: true,
        allowAnalytics: true,
        updatedAt: true,
      },
    });
  }

  async updatePrivacySettings(
    userId: string,
    input: UpdatePrivacySettingsInput
  ): Promise<PrivacySettingsDTO> {
    return this.prisma.privacySetting.upsert({
      where: { userId },
      create: {
        userId,
        profileVisibility: input.profileVisibility,
        allowAnalytics: input.allowAnalytics,
      },
      update: {
        profileVisibility: input.profileVisibility,
        allowAnalytics: input.allowAnalytics,
      },
      select: {
        profileVisibility: true,
        allowAnalytics: true,
        updatedAt: true,
      },
    });
  }

  async deleteAccount(userId: string, input: DeleteAccountInput): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        passwordHash: true,
        memberships: {
          include: {
            tenant: {
              select: { id: true, isPersonal: true },
            },
          },
        },
      },
    });

    if (!user) {
      throw ApiError.notFound('Account not found.');
    }

    const passwordValid = await verifyPassword(input.password, user.passwordHash);
    if (!passwordValid) {
      throw ApiError.badRequest(
        'Incorrect password. Account deletion cancelled.',
        [{ field: 'password', message: 'Incorrect password' }],
        'INCORRECT_PASSWORD'
      );
    }

    const personalTenantIds = user.memberships
      .filter((m) => m.tenant.isPersonal && m.role === 'OWNER')
      .map((m) => m.tenant.id);

    await this.prisma.$transaction(async (tx) => {
      if (personalTenantIds.length > 0) {
        await tx.tenant.deleteMany({
          where: { id: { in: personalTenantIds } },
        });
      }
      await tx.user.delete({
        where: { id: userId },
      });
    });
  }
}
