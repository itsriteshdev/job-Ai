import type { GeneratedResumeStatus, PrismaClient, StorageProvider } from '@prisma/client';
import type { AtsReport, ResumeContent, ResumeTemplateKey } from './resumeGenerator.types';

const DEFAULT_TEMPLATES: Array<{
  templateKey: ResumeTemplateKey;
  name: string;
  description: string;
}> = [
  {
    templateKey: 'ats-classic',
    name: 'ATS Classic',
    description:
      'Single-column layout with simple typography and standard section headings. Best default option for ATS compatibility.',
  },
  {
    templateKey: 'modern-professional',
    name: 'Modern Professional',
    description:
      'Clean typography, balanced spacing, and subtle navy/indigo hierarchy designed for modern hiring teams.',
  },
  {
    templateKey: 'minimal',
    name: 'Minimal',
    description:
      'Compact black-and-white layout with crisp dividers and maximum readability.',
  },
  {
    templateKey: 'developer',
    name: 'Developer Resume',
    description:
      'Engineered for software roles with prominent categorized technical skills, GitHub/portfolio links, and clean project presentation.',
  },
];

export class ResumeGeneratorRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async ensureDefaultTemplates() {
    const existing = await this.prisma.resumeTemplate.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (existing.length >= DEFAULT_TEMPLATES.length) {
      return existing;
    }

    for (const tpl of DEFAULT_TEMPLATES) {
      await this.prisma.resumeTemplate.upsert({
        where: { templateKey: tpl.templateKey },
        create: {
          templateKey: tpl.templateKey,
          name: tpl.name,
          description: tpl.description,
          isActive: true,
        },
        update: {},
      });
    }

    return this.prisma.resumeTemplate.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findTemplateByKey(templateKey: string) {
    await this.ensureDefaultTemplates();
    return this.prisma.resumeTemplate.findUnique({ where: { templateKey } });
  }

  async findTemplateById(templateId: string) {
    await this.ensureDefaultTemplates();
    return this.prisma.resumeTemplate.findUnique({ where: { id: templateId } });
  }

  async createGeneratedResume(data: {
    userId: string;
    tenantId: string;
    candidateProfileId: string;
    jobId: string;
    matchId: string | null;
    title: string;
    templateId: string;
    status: GeneratedResumeStatus;
    content: ResumeContent;
    atsReport: AtsReport;
    validationWarnings: string[];
    generationModel: string;
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
    processingMs: number;
    langsmithRunId: string | null;
  }) {
    const created = await this.prisma.generatedResume.create({
      data: {
        userId: data.userId,
        tenantId: data.tenantId,
        candidateProfileId: data.candidateProfileId,
        jobId: data.jobId,
        matchId: data.matchId,
        title: data.title,
        templateId: data.templateId,
        status: data.status,
        content: data.content as any,
        atsReport: data.atsReport as any,
        validationWarnings: data.validationWarnings,
        currentVersion: 1,
        generationModel: data.generationModel,
        promptTokens: data.promptTokens,
        completionTokens: data.completionTokens,
        totalTokens: data.totalTokens,
        processingMs: data.processingMs,
        langsmithRunId: data.langsmithRunId,
      },
      include: {
        template: true,
        job: { select: { id: true, title: true, companyName: true, location: true } },
        exports: { orderBy: { createdAt: 'desc' } },
      },
    });

    await this.prisma.resumeGenerationHistory.create({
      data: {
        generatedResumeId: created.id,
        versionNumber: 1,
        content: data.content as any,
        generationModel: data.generationModel,
        note: 'Initial AI-generated tailored resume',
      },
    });

    return created;
  }

  async listByUser(tenantId: string, userId: string, filters?: { jobId?: string; search?: string }) {
    const rows = await this.prisma.generatedResume.findMany({
      where: {
        tenantId,
        userId,
        ...(filters?.jobId ? { jobId: filters.jobId } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        template: true,
        job: { select: { id: true, title: true, companyName: true, location: true } },
        exports: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      return rows.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.job?.title.toLowerCase().includes(q) ||
          r.job?.companyName.toLowerCase().includes(q)
      );
    }
    return rows;
  }

  async findOwnedById(id: string, tenantId: string, userId: string) {
    return this.prisma.generatedResume.findFirst({
      where: { id, tenantId, userId },
      include: {
        template: true,
        job: { select: { id: true, title: true, companyName: true, location: true } },
        exports: { orderBy: { createdAt: 'desc' } },
      },
    });
  }

  async updateGeneratedResume(
    id: string,
    data: {
      title?: string;
      templateId?: string;
      status?: GeneratedResumeStatus;
      content?: ResumeContent;
      atsReport?: AtsReport;
      validationWarnings?: string[];
      currentVersion?: number;
      historyNote?: string;
      generationModel?: string | null;
    }
  ) {
    const updated = await this.prisma.generatedResume.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.templateId !== undefined ? { templateId: data.templateId } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.content !== undefined ? { content: data.content as any } : {}),
        ...(data.atsReport !== undefined ? { atsReport: data.atsReport as any } : {}),
        ...(data.validationWarnings !== undefined
          ? { validationWarnings: data.validationWarnings }
          : {}),
        ...(data.currentVersion !== undefined ? { currentVersion: data.currentVersion } : {}),
      },
      include: {
        template: true,
        job: { select: { id: true, title: true, companyName: true, location: true } },
        exports: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (data.content && data.currentVersion) {
      await this.prisma.resumeGenerationHistory.create({
        data: {
          generatedResumeId: id,
          versionNumber: data.currentVersion,
          content: data.content as any,
          generationModel: data.generationModel ?? null,
          note: data.historyNote ?? 'User edited draft',
        },
      });
    }

    return updated;
  }

  async listHistory(generatedResumeId: string) {
    return this.prisma.resumeGenerationHistory.findMany({
      where: { generatedResumeId },
      orderBy: { versionNumber: 'desc' },
    });
  }

  async createExport(data: {
    generatedResumeId: string;
    storageProvider: StorageProvider;
    filePath: string;
    fileFormat: string;
    fileSize: number;
    checksumSha256: string;
  }) {
    const exp = await this.prisma.resumeExport.create({ data });
    await this.prisma.generatedResume.update({
      where: { id: data.generatedResumeId },
      data: { status: 'EXPORTED' },
    });
    return exp;
  }

  async listExports(generatedResumeId: string) {
    return this.prisma.resumeExport.findMany({
      where: { generatedResumeId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findExportById(exportId: string, generatedResumeId: string) {
    return this.prisma.resumeExport.findFirst({
      where: { id: exportId, generatedResumeId },
    });
  }

  async deleteGeneratedResume(id: string) {
    return this.prisma.generatedResume.delete({ where: { id } });
  }
}
