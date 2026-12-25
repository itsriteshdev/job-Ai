import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type {
  CreateCertificationInput,
  UpdateCertificationInput,
} from './certifications.schema';

export class CertificationsService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(userId: string, tenantId: string) {
    return this.prisma.certification.findMany({
      where: { userId, tenantId },
      orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async create(userId: string, tenantId: string, input: CreateCertificationInput) {
    return this.prisma.certification.create({
      data: {
        userId,
        tenantId,
        name: input.name,
        issuingOrganization: input.issuingOrganization,
        issueDate: input.issueDate,
        expiryDate: (input.expiryDate as Date | null) ?? null,
        credentialId: input.credentialId ?? null,
        credentialUrl: input.credentialUrl ?? null,
      },
    });
  }

  async update(
    id: string,
    userId: string,
    tenantId: string,
    input: UpdateCertificationInput
  ) {
    const existing = await this.prisma.certification.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Certification not found.');
    }

    return this.prisma.certification.update({
      where: { id },
      data: {
        name: input.name,
        issuingOrganization: input.issuingOrganization,
        issueDate: input.issueDate,
        expiryDate: (input.expiryDate as Date | null) ?? null,
        credentialId: input.credentialId ?? null,
        credentialUrl: input.credentialUrl ?? null,
      },
    });
  }

  async remove(id: string, userId: string, tenantId: string) {
    const existing = await this.prisma.certification.findFirst({
      where: { id, userId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw ApiError.notFound('Certification not found.');
    }

    await this.prisma.certification.delete({ where: { id } });
  }
}
