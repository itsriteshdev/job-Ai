import crypto from 'node:crypto';
import type {
  EmploymentType,
  NotificationType,
  PrismaClient,
  ProfileVisibility,
  ResumeExtractionStatus,
  ResumeFileType,
  SkillCategory,
  SkillLevel,
  StorageProvider,
  TenantRole,
} from '@prisma/client';

function project<T extends Record<string, any>>(
  row: T,
  select?: Record<string, any>,
  include?: Record<string, any>,
  resolveRelation?: (key: string, spec: any) => any
): any {
  const result: Record<string, any> = select ? {} : { ...row };
  if (select) {
    for (const key of Object.keys(select)) {
      const spec = select[key];
      if (!spec) continue;
      if (resolveRelation && !(key in row)) {
        result[key] = resolveRelation(key, spec);
      } else if (spec === true) {
        result[key] = row[key];
      } else if (resolveRelation) {
        result[key] = resolveRelation(key, spec);
      }
    }
  }
  if (include && resolveRelation) {
    for (const key of Object.keys(include)) {
      const spec = include[key];
      if (!spec) continue;
      result[key] = resolveRelation(key, spec);
    }
  }
  return result;
}

export function createInMemoryPrisma(): {
  prisma: PrismaClient;
  seedNotification: (data: {
    tenantId: string;
    userId: string;
    title: string;
    message: string;
    type?: NotificationType;
  }) => any;
  getPasswordResetTokens: () => any[];
  getRefreshTokens: () => any[];
  getResumeExtractions: () => any[];
} {
  const users = new Map<string, any>();
  const tenants = new Map<string, any>();
  const tenantMembers = new Map<string, any>();
  const userProfiles = new Map<string, any>();
  const refreshTokens = new Map<string, any>();
  const passwordResetTokens = new Map<string, any>();
  const notificationPreferences = new Map<string, any>();
  const privacySettings = new Map<string, any>();
  const notifications = new Map<string, any>();

  // Phase 2 stores
  const candidateProfiles = new Map<string, any>();
  const educations = new Map<string, any>();
  const skills = new Map<string, any>();
  const candidateSkills = new Map<string, any>();
  const experiences = new Map<string, any>();
  const projects = new Map<string, any>();
  const certifications = new Map<string, any>();
  const resumes = new Map<string, any>();
  const resumeVersions = new Map<string, any>();
  const resumeExtractions = new Map<string, any>();

  // Phase 3 stores
  const jobs = new Map<string, any>();
  const jobSources = new Map<string, any>();
  const savedJobs = new Map<string, any>();
  const jobAlerts = new Map<string, any>();
  const jobIngestionLogs = new Map<string, any>();
  const jobNotifications = new Map<string, any>();

  // Phase 4 stores
  const jobAnalyses = new Map<string, any>();
  const jobSkillRequirements = new Map<string, any>();
  const jobRequirements = new Map<string, any>();
  const jobAnalysisHistory = new Map<string, any>();

  // Phase 5 stores
  const skillTaxonomies = new Map<string, any>();
  const jobMatches = new Map<string, any>();
  const jobMatchSkills = new Map<string, any>();

  // Phase 6 stores
  const resumeTemplates = new Map<string, any>();
  const generatedResumes = new Map<string, any>();
  const resumeGenerationHistories = new Map<string, any>();
  const resumeExports = new Map<string, any>();

  // Phase 7 stores
  const aiWorkflowExecutions = new Map<string, any>();
  const aiUsageMetrics = new Map<string, any>();
  const aiEvaluationRuns = new Map<string, any>();
  const aiEvaluationResults = new Map<string, any>();

  // Phase 8 stores
  const greenhouseBoards = new Map<string, any>();
  const externalJobMetadatas = new Map<string, any>();

  const buildMemberships = (userId: string, spec: any) =>
    Array.from(tenantMembers.values())
      .filter((m) => m.userId === userId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((m) =>
        project(m, spec?.select, spec?.include, (k, s) => {
          if (k === 'tenant') {
            const t = tenants.get(m.tenantId);
            return t ? project(t, s?.select, s?.include) : null;
          }
          return null;
        })
      );

  const resolveUserRelation = (u: any, key: string, spec: any) => {
    if (key === 'memberships') return buildMemberships(u.id, spec);
    if (key === 'profile') {
      const p = Array.from(userProfiles.values()).find((r) => r.userId === u.id);
      return p ? project(p, spec?.select, spec?.include) : null;
    }
    if (key === 'candidateProfile') {
      const p = Array.from(candidateProfiles.values()).find((r) => r.userId === u.id);
      return p ? project(p, spec?.select, spec?.include) : null;
    }
    return null;
  };

  const resolveTenantRelation = (t: any, key: string, spec: any) => {
    if (key === '_count' && spec?.select?.members) {
      return {
        members: Array.from(tenantMembers.values()).filter((m) => m.tenantId === t.id).length,
      };
    }
    return null;
  };

  const resolveResumeRelation = (r: any, key: string, spec: any) => {
    if (key === 'versions') {
      const list = Array.from(resumeVersions.values())
        .filter((v) => v.resumeId === r.id)
        .sort((a, b) => b.versionNumber - a.versionNumber);
      const limited = spec?.take ? list.slice(0, spec.take) : list;
      return limited.map((v) => project(v, spec?.select));
    }
    if (key === 'extraction') {
      const ext = Array.from(resumeExtractions.values()).find((e) => e.resumeId === r.id);
      return ext ? project(ext, spec?.select) : null;
    }
    return null;
  };

  const matchesBasicWhere = (row: any, where?: any) => {
    if (!where) return true;
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === 'id' && typeof v === 'object' && v !== null && 'in' in v) {
        if (!(v as any).in.includes(row.id)) return false;
      } else if (row[k] !== v) {
        return false;
      }
    }
    return true;
  };

  const delegate: any = {
    user: {
      findUnique: async ({ where, select, include }: any) => {
        const row = where.id
          ? users.get(where.id)
          : Array.from(users.values()).find((u) => u.email === where.email);
        return row ? project(row, select, include, (k, s) => resolveUserRelation(row, k, s)) : null;
      },
      findUniqueOrThrow: async (args: any) => {
        const res = await delegate.user.findUnique(args);
        if (!res) throw new Error('User not found');
        return res;
      },
      create: async ({ data, select, include }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          name: data.name,
          email: data.email,
          passwordHash: data.passwordHash,
          createdAt: now,
          updatedAt: now,
        };
        users.set(row.id, row);
        return project(row, select, include, (k, s) => resolveUserRelation(row, k, s));
      },
      update: async ({ where, data, select, include }: any) => {
        const row = users.get(where.id);
        if (!row) throw new Error('User not found');
        if (data.name !== undefined) row.name = data.name;
        if (data.passwordHash !== undefined) row.passwordHash = data.passwordHash;
        row.updatedAt = new Date();
        return project(row, select, include, (k, s) => resolveUserRelation(row, k, s));
      },
      delete: async ({ where }: any) => {
        const row = users.get(where.id);
        if (!row) throw new Error('User not found');
        users.delete(where.id);
        for (const map of [
          tenantMembers,
          userProfiles,
          refreshTokens,
          passwordResetTokens,
          notificationPreferences,
          privacySettings,
          notifications,
          candidateProfiles,
          educations,
          candidateSkills,
          experiences,
          projects,
          certifications,
          resumes,
          resumeExtractions,
        ]) {
          for (const [k, v] of map) if (v.userId === where.id) map.delete(k);
        }
        return row;
      },
    },
    tenant: {
      findUnique: async ({ where, select, include }: any) => {
        const row = where.id
          ? tenants.get(where.id)
          : Array.from(tenants.values()).find((t) => t.slug === where.slug);
        return row ? project(row, select, include, (k, s) => resolveTenantRelation(row, k, s)) : null;
      },
      findUniqueOrThrow: async (args: any) => {
        const res = await delegate.tenant.findUnique(args);
        if (!res) throw new Error('Tenant not found');
        return res;
      },
      create: async ({ data, select, include }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          name: data.name,
          slug: data.slug,
          isPersonal: data.isPersonal ?? true,
          createdAt: now,
          updatedAt: now,
        };
        tenants.set(row.id, row);
        return project(row, select, include, (k, s) => resolveTenantRelation(row, k, s));
      },
      update: async ({ where, data, select, include }: any) => {
        const row = tenants.get(where.id);
        if (!row) throw new Error('Tenant not found');
        if (data.name !== undefined) row.name = data.name;
        row.updatedAt = new Date();
        return project(row, select, include, (k, s) => resolveTenantRelation(row, k, s));
      },
      deleteMany: async ({ where }: any) => {
        const ids: string[] = where?.id?.in ?? [];
        let count = 0;
        for (const id of ids) {
          if (tenants.delete(id)) {
            count++;
            for (const [k, v] of tenantMembers) if (v.tenantId === id) tenantMembers.delete(k);
            for (const [k, v] of notifications) if (v.tenantId === id) notifications.delete(k);
          }
        }
        return { count };
      },
    },
    tenantMember: {
      findUnique: async ({ where, select, include }: any) => {
        const { userId, tenantId } = where.userId_tenantId;
        const row = Array.from(tenantMembers.values()).find(
          (m) => m.userId === userId && m.tenantId === tenantId
        );
        if (!row) return null;
        return project(row, select, include, (k, s) => {
          if (k === 'tenant') {
            const t = tenants.get(row.tenantId);
            return t ? project(t, s?.select, s?.include) : null;
          }
          if (k === 'user') {
            const u = users.get(row.userId);
            return u ? project(u, s?.select, s?.include) : null;
          }
          return null;
        });
      },
      findMany: async ({ where, select, include }: any) =>
        Array.from(tenantMembers.values())
          .filter((m) => !where?.tenantId || m.tenantId === where.tenantId)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((row) =>
            project(row, select, include, (k, s) => {
              if (k === 'user') {
                const u = users.get(row.userId);
                return u ? project(u, s?.select, s?.include) : null;
              }
              return null;
            })
          ),
      create: async ({ data, select, include }: any) => {
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          tenantId: data.tenantId,
          role: (data.role ?? 'MEMBER') as TenantRole,
          createdAt: new Date(),
        };
        tenantMembers.set(row.id, row);
        return project(row, select, include);
      },
    },
    userProfile: {
      findUnique: async ({ where, select }: any) => {
        const row = Array.from(userProfiles.values()).find((p) => p.userId === where.userId);
        return row ? project(row, select) : null;
      },
      create: async ({ data, select }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          headline: data.headline ?? null,
          phone: data.phone ?? null,
          location: data.location ?? null,
          bio: data.bio ?? null,
          createdAt: now,
          updatedAt: now,
        };
        userProfiles.set(row.id, row);
        return project(row, select);
      },
      upsert: async ({ where, create, update, select }: any) => {
        const existing = Array.from(userProfiles.values()).find((p) => p.userId === where.userId);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return project(existing, select);
        }
        return delegate.userProfile.create({ data: create, select });
      },
    },
    candidateProfile: {
      findUnique: async ({ where, select }: any) => {
        const row = Array.from(candidateProfiles.values()).find((p) => p.userId === where.userId);
        return row ? project(row, select) : null;
      },
      create: async ({ data, select }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          tenantId: data.tenantId,
          phone: data.phone ?? null,
          location: data.location ?? null,
          linkedinUrl: data.linkedinUrl ?? null,
          githubUrl: data.githubUrl ?? null,
          portfolioUrl: data.portfolioUrl ?? null,
          headline: data.headline ?? null,
          professionalSummary: data.professionalSummary ?? null,
          createdAt: now,
          updatedAt: now,
        };
        candidateProfiles.set(row.id, row);
        return project(row, select);
      },
      upsert: async ({ where, create, update, select }: any) => {
        const existing = Array.from(candidateProfiles.values()).find(
          (p) => p.userId === where.userId
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return project(existing, select);
        }
        return delegate.candidateProfile.create({ data: create, select });
      },
    },
    education: {
      findMany: async ({ where }: any) =>
        Array.from(educations.values())
          .filter((e) => matchesBasicWhere(e, where))
          .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.startYear - a.startYear),
      findFirst: async ({ where, select }: any) => {
        const row = Array.from(educations.values()).find((e) => matchesBasicWhere(e, where));
        return row ? project(row, select) : null;
      },
      count: async ({ where }: any) =>
        Array.from(educations.values()).filter((e) => matchesBasicWhere(e, where)).length,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        educations.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = educations.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      delete: async ({ where }: any) => {
        const row = educations.get(where.id);
        educations.delete(where.id);
        return row;
      },
    },
    skill: {
      upsert: async ({ where, create, select }: any) => {
        let row = Array.from(skills.values()).find((s) => s.name === where.name);
        if (!row) {
          const now = new Date();
          row = {
            id: crypto.randomUUID(),
            name: create.name,
            displayName: create.displayName,
            category: (create.category ?? 'TECHNICAL') as SkillCategory,
            createdAt: now,
            updatedAt: now,
          };
          skills.set(row.id, row);
        }
        return project(row, select);
      },
    },
    candidateSkill: {
      findUnique: async ({ where, select }: any) => {
        const { userId, tenantId, skillId } = where.userId_tenantId_skillId;
        const row = Array.from(candidateSkills.values()).find(
          (s) => s.userId === userId && s.tenantId === tenantId && s.skillId === skillId
        );
        return row ? project(row, select) : null;
      },
      findFirst: async ({ where, select }: any) => {
        const row = Array.from(candidateSkills.values()).find((s) => matchesBasicWhere(s, where));
        return row ? project(row, select) : null;
      },
      findMany: async ({ where, select, include }: any) =>
        Array.from(candidateSkills.values())
          .filter((s) => matchesBasicWhere(s, where))
          .map((row) =>
            project(row, select, include, (k, s) => {
              if (k === 'skill') {
                const sk = skills.get(row.skillId);
                return sk ? project(sk, s?.select) : null;
              }
              return null;
            })
          ),
      count: async ({ where }: any) =>
        Array.from(candidateSkills.values()).filter((s) => matchesBasicWhere(s, where)).length,
      create: async ({ data, select, include }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          tenantId: data.tenantId,
          skillId: data.skillId,
          category: (data.category ?? 'TECHNICAL') as SkillCategory,
          level: (data.level ?? 'INTERMEDIATE') as SkillLevel,
          yearsExperience: data.yearsExperience ?? null,
          isVerified: data.isVerified ?? true,
          createdAt: now,
          updatedAt: now,
        };
        candidateSkills.set(row.id, row);
        return project(row, select, include, (k, s) => {
          if (k === 'skill') {
            const sk = skills.get(row.skillId);
            return sk ? project(sk, s?.select) : null;
          }
          return null;
        });
      },
      update: async ({ where, data, select, include }: any) => {
        const row = candidateSkills.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return project(row, select, include, (k, s) => {
          if (k === 'skill') {
            const sk = skills.get(row.skillId);
            return sk ? project(sk, s?.select) : null;
          }
          return null;
        });
      },
      delete: async ({ where }: any) => {
        const row = candidateSkills.get(where.id);
        candidateSkills.delete(where.id);
        return row;
      },
    },
    experience: {
      findMany: async ({ where }: any) =>
        Array.from(experiences.values())
          .filter((e) => matchesBasicWhere(e, where))
          .sort(
            (a, b) =>
              Number(b.isCurrent) - Number(a.isCurrent) ||
              new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
          ),
      findFirst: async ({ where, select }: any) => {
        const row = Array.from(experiences.values()).find((e) => matchesBasicWhere(e, where));
        return row ? project(row, select) : null;
      },
      count: async ({ where }: any) =>
        Array.from(experiences.values()).filter((e) => matchesBasicWhere(e, where)).length,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          ...data,
          employmentType: (data.employmentType ?? 'FULL_TIME') as EmploymentType,
          createdAt: now,
          updatedAt: now,
        };
        experiences.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = experiences.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      delete: async ({ where }: any) => {
        const row = experiences.get(where.id);
        experiences.delete(where.id);
        return row;
      },
    },
    project: {
      findMany: async ({ where, select }: any) =>
        Array.from(projects.values())
          .filter((p) => matchesBasicWhere(p, where))
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map((row) => project(row, select)),
      findFirst: async ({ where, select }: any) => {
        const row = Array.from(projects.values()).find((p) => matchesBasicWhere(p, where));
        return row ? project(row, select) : null;
      },
      count: async ({ where }: any) =>
        Array.from(projects.values()).filter((p) => matchesBasicWhere(p, where)).length,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        projects.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = projects.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      delete: async ({ where }: any) => {
        const row = projects.get(where.id);
        projects.delete(where.id);
        return row;
      },
    },
    certification: {
      findMany: async ({ where }: any) =>
        Array.from(certifications.values())
          .filter((c) => matchesBasicWhere(c, where))
          .sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime()),
      findFirst: async ({ where, select }: any) => {
        const row = Array.from(certifications.values()).find((c) => matchesBasicWhere(c, where));
        return row ? project(row, select) : null;
      },
      count: async ({ where }: any) =>
        Array.from(certifications.values()).filter((c) => matchesBasicWhere(c, where)).length,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        certifications.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = certifications.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      delete: async ({ where }: any) => {
        const row = certifications.get(where.id);
        certifications.delete(where.id);
        return row;
      },
    },
    resume: {
      findMany: async ({ where, select, include }: any) =>
        Array.from(resumes.values())
          .filter((r) => matchesBasicWhere(r, where))
          .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || b.createdAt.getTime() - a.createdAt.getTime())
          .map((row) => project(row, select, include, (k, s) => resolveResumeRelation(row, k, s))),
      findFirst: async ({ where, select, include }: any) => {
        const row = Array.from(resumes.values()).find((r) => matchesBasicWhere(r, where));
        return row ? project(row, select, include, (k, s) => resolveResumeRelation(row, k, s)) : null;
      },
      count: async ({ where }: any) =>
        Array.from(resumes.values()).filter((r) => matchesBasicWhere(r, where)).length,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          ...data,
          fileType: data.fileType as ResumeFileType,
          storageProvider: (data.storageProvider ?? 'LOCAL_PRIVATE') as StorageProvider,
          createdAt: now,
          updatedAt: now,
        };
        resumes.set(row.id, row);
        return row;
      },
      update: async ({ where, data, select, include }: any) => {
        const row = resumes.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return project(row, select, include, (k, s) => resolveResumeRelation(row, k, s));
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of resumes.values()) {
          if (matchesBasicWhere(row, where)) {
            Object.assign(row, data, { updatedAt: new Date() });
            count++;
          }
        }
        return { count };
      },
      delete: async ({ where }: any) => {
        const row = resumes.get(where.id);
        resumes.delete(where.id);
        for (const [k, v] of resumeVersions) if (v.resumeId === where.id) resumeVersions.delete(k);
        for (const [k, v] of resumeExtractions) if (v.resumeId === where.id) resumeExtractions.delete(k);
        return row;
      },
    },
    resumeVersion: {
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        resumeVersions.set(row.id, row);
        return row;
      },
    },
    resumeExtraction: {
      findUnique: async ({ where }: any) =>
        Array.from(resumeExtractions.values()).find((e) => e.resumeId === where.resumeId) ?? null,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          resumeId: data.resumeId,
          resumeVersionId: data.resumeVersionId ?? null,
          userId: data.userId,
          tenantId: data.tenantId,
          status: (data.status ?? 'PENDING') as ResumeExtractionStatus,
          rawTextLength: data.rawTextLength ?? 0,
          errorMessage: data.errorMessage ?? null,
          extractedData: data.extractedData ?? null,
          aiModel: data.aiModel ?? null,
          processingMs: data.processingMs ?? null,
          promptTokens: data.promptTokens ?? null,
          completionTokens: data.completionTokens ?? null,
          totalTokens: data.totalTokens ?? null,
          langsmithRunId: data.langsmithRunId ?? null,
          confirmedAt: data.confirmedAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
        resumeExtractions.set(row.id, row);
        return row;
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = Array.from(resumeExtractions.values()).find(
          (e) => e.resumeId === where.resumeId
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        return delegate.resumeExtraction.create({ data: create });
      },
      update: async ({ where, data }: any) => {
        const row = Array.from(resumeExtractions.values()).find(
          (e) => e.resumeId === where.resumeId
        );
        if (!row) throw new Error('ResumeExtraction not found');
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    refreshToken: {
      findUnique: async ({ where, select, include }: any) => {
        const row = Array.from(refreshTokens.values()).find((t) => t.tokenHash === where.tokenHash);
        if (!row) return null;
        return project(row, select, include, (k, s) => {
          if (k === 'user') {
            const u = users.get(row.userId);
            return u ? project(u, s?.select, s?.include, (uk, us) => resolveUserRelation(u, uk, us)) : null;
          }
          return null;
        });
      },
      create: async ({ data }: any) => {
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          familyId: data.familyId,
          tokenHash: data.tokenHash,
          expiresAt: data.expiresAt,
          revokedAt: null,
          replacedByTokenHash: null,
          rememberMe: data.rememberMe ?? false,
          userAgent: data.userAgent ?? null,
          ipAddress: data.ipAddress ?? null,
          createdAt: new Date(),
        };
        refreshTokens.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = refreshTokens.get(where.id);
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of refreshTokens.values()) {
          if (matchesBasicWhere(row, where)) {
            Object.assign(row, data);
            count++;
          }
        }
        return { count };
      },
    },
    passwordResetToken: {
      findUnique: async ({ where, select }: any) => {
        const row = Array.from(passwordResetTokens.values()).find(
          (t) => t.tokenHash === where.tokenHash
        );
        return row ? project(row, select) : null;
      },
      create: async ({ data }: any) => {
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          tokenHash: data.tokenHash,
          expiresAt: data.expiresAt,
          usedAt: null,
          createdAt: new Date(),
        };
        passwordResetTokens.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = passwordResetTokens.get(where.id);
        Object.assign(row, data);
        return row;
      },
    },
    notificationPreference: {
      findUnique: async ({ where, select }: any) => {
        const row = Array.from(notificationPreferences.values()).find(
          (p) => p.userId === where.userId
        );
        return row ? project(row, select) : null;
      },
      create: async ({ data, select }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          emailEnabled: data.emailEnabled ?? true,
          inAppEnabled: data.inAppEnabled ?? true,
          browserEnabled: data.browserEnabled ?? false,
          jobMatchAlerts: data.jobMatchAlerts ?? true,
          applicationUpdates: data.applicationUpdates ?? true,
          weeklyDigest: data.weeklyDigest ?? false,
          createdAt: now,
          updatedAt: now,
        };
        notificationPreferences.set(row.id, row);
        return project(row, select);
      },
      upsert: async ({ where, create, update, select }: any) => {
        const existing = Array.from(notificationPreferences.values()).find(
          (p) => p.userId === where.userId
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return project(existing, select);
        }
        return delegate.notificationPreference.create({ data: create, select });
      },
    },
    privacySetting: {
      findUnique: async ({ where, select }: any) => {
        const row = Array.from(privacySettings.values()).find((p) => p.userId === where.userId);
        return row ? project(row, select) : null;
      },
      create: async ({ data, select }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          profileVisibility: (data.profileVisibility ?? 'PRIVATE') as ProfileVisibility,
          allowAnalytics: data.allowAnalytics ?? true,
          createdAt: now,
          updatedAt: now,
        };
        privacySettings.set(row.id, row);
        return project(row, select);
      },
      upsert: async ({ where, create, update, select }: any) => {
        const existing = Array.from(privacySettings.values()).find(
          (p) => p.userId === where.userId
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return project(existing, select);
        }
        return delegate.privacySetting.create({ data: create, select });
      },
    },
    notification: {
      findMany: async ({ where, take, select }: any) =>
        Array.from(notifications.values())
          .filter((n) => matchesBasicWhere(n, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, take ?? 20)
          .map((row) => project(row, select)),
      count: async ({ where }: any) =>
        Array.from(notifications.values()).filter((n) => matchesBasicWhere(n, where)).length,
    },
    job: {
      findMany: async ({ where, select, include }: any) =>
        Array.from(jobs.values())
          .filter((j) => {
            if (!where) return true;
            if (where.status && j.status !== where.status) return false;
            if (where.OR && Array.isArray(where.OR)) {
              const orMatch = where.OR.some((clause: any) => matchesBasicWhere(j, clause));
              if (!orMatch) return false;
              const { OR: _or, ...rest } = where;
              return matchesBasicWhere(j, rest);
            }
            return matchesBasicWhere(j, where);
          })
          .map((row) =>
            project(row, select, include, (k, s) => {
              if (k === 'externalMetadata') {
                const m = Array.from(externalJobMetadatas.values()).find(
                  (em) => em.jobId === row.id
                );
                return m ? project(m, s?.select) : null;
              }
              return null;
            })
          ),
      findFirst: async ({ where, select, include }: any) => {
        const row = Array.from(jobs.values()).find((j) => {
          if (!where) return true;
          if (where.id && j.id !== where.id) return false;
          if (where.OR && Array.isArray(where.OR)) {
            const orMatch = where.OR.some((clause: any) => matchesBasicWhere(j, clause));
            if (!orMatch) return false;
            const { OR: _or, ...rest } = where;
            return matchesBasicWhere(j, rest);
          }
          return matchesBasicWhere(j, where);
        });
        if (!row) return null;
        return project(row, select, include, (k, s) => {
          if (k === 'externalMetadata') {
            const m = Array.from(externalJobMetadatas.values()).find((em) => em.jobId === row.id);
            return m ? project(m, s?.select) : null;
          }
          return null;
        });
      },
      count: async ({ where }: any) =>
        Array.from(jobs.values()).filter((j) => matchesBasicWhere(j, where)).length,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        jobs.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = jobs.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    jobAnalysis: {
      findUnique: async ({ where, include }: any) => {
        let row: any = null;
        if (where.id) {
          row = jobAnalyses.get(where.id) ?? null;
        } else if (where.jobId_descriptionHash) {
          const { jobId, descriptionHash } = where.jobId_descriptionHash;
          row =
            Array.from(jobAnalyses.values()).find(
              (a) => a.jobId === jobId && a.descriptionHash === descriptionHash
            ) ?? null;
        }
        if (!row) return null;
        return project(row, undefined, include, (k, s) => {
          if (k === 'skills') {
            return Array.from(jobSkillRequirements.values()).filter((sk) => sk.analysisId === row.id);
          }
          if (k === 'requirements') {
            return Array.from(jobRequirements.values()).filter((rq) => rq.analysisId === row.id);
          }
          if (k === 'job') {
            const j = jobs.get(row.jobId);
            return j ? project(j, s?.select) : null;
          }
          return null;
        });
      },
      findFirst: async ({ where, include }: any) => {
        const row =
          Array.from(jobAnalyses.values())
            .filter((a) => matchesBasicWhere(a, where))
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
        if (!row) return null;
        return project(row, undefined, include, (k) => {
          if (k === 'skills') {
            return Array.from(jobSkillRequirements.values()).filter((sk) => sk.analysisId === row.id);
          }
          if (k === 'requirements') {
            return Array.from(jobRequirements.values()).filter((rq) => rq.analysisId === row.id);
          }
          return null;
        });
      },
      upsert: async ({ where, create, update }: any) => {
        const { jobId, descriptionHash } = where.jobId_descriptionHash;
        const existing = Array.from(jobAnalyses.values()).find(
          (a) => a.jobId === jobId && a.descriptionHash === descriptionHash
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          responsibilities: [],
          qualifications: [],
          preferredQualifications: [],
          additionalRequirements: [],
          retryCount: 0,
          ...create,
          createdAt: now,
          updatedAt: now,
        };
        jobAnalyses.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = jobAnalyses.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    jobSkillRequirement: {
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [k, v] of jobSkillRequirements) {
          if (v.analysisId === where.analysisId) {
            jobSkillRequirements.delete(k);
            count++;
          }
        }
        return { count };
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const row = { id: crypto.randomUUID(), ...item, createdAt: new Date() };
          jobSkillRequirements.set(row.id, row);
        }
        return { count: data.length };
      },
    },
    jobRequirement: {
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [k, v] of jobRequirements) {
          if (v.analysisId === where.analysisId) {
            jobRequirements.delete(k);
            count++;
          }
        }
        return { count };
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const row = { id: crypto.randomUUID(), ...item, createdAt: new Date() };
          jobRequirements.set(row.id, row);
        }
        return { count: data.length };
      },
    },
    jobAnalysisHistory: {
      findMany: async ({ where, include }: any) =>
        Array.from(jobAnalysisHistory.values())
          .filter((h) => matchesBasicWhere(h, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((row) =>
            project(row, undefined, include, (k, s) => {
              if (k === 'analysis') {
                const a = jobAnalyses.get(row.analysisId);
                return a ? project(a, s?.select) : null;
              }
              return null;
            })
          ),
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        jobAnalysisHistory.set(row.id, row);
        return row;
      },
    },
    skillTaxonomy: {
      upsert: async ({ where, create, update }: any) => {
        let row = Array.from(skillTaxonomies.values()).find(
          (t) => t.canonicalName === where.canonicalName
        );
        if (row) {
          Object.assign(row, update, { updatedAt: new Date() });
          return row;
        }
        const now = new Date();
        row = { id: crypto.randomUUID(), ...create, createdAt: now, updatedAt: now };
        skillTaxonomies.set(row.id, row);
        return row;
      },
    },
    jobMatch: {
      findUnique: async ({ where, include }: any) => {
        let row: any = null;
        if (where.id) {
          row = jobMatches.get(where.id) ?? null;
        } else if (where.userId_tenantId_jobId) {
          const { userId, tenantId, jobId } = where.userId_tenantId_jobId;
          row =
            Array.from(jobMatches.values()).find(
              (m) => m.userId === userId && m.tenantId === tenantId && m.jobId === jobId
            ) ?? null;
        }
        if (!row) return null;
        return project(row, undefined, include, (k, s) => {
          if (k === 'skills') {
            return Array.from(jobMatchSkills.values()).filter((ms) => ms.matchId === row.id);
          }
          if (k === 'job') {
            const j = jobs.get(row.jobId);
            return j ? project(j, s?.select) : null;
          }
          return null;
        });
      },
      findFirst: async ({ where, include }: any) => {
        const row =
          Array.from(jobMatches.values()).find((m) => matchesBasicWhere(m, where)) ?? null;
        if (!row) return null;
        return project(row, undefined, include, (k, s) => {
          if (k === 'skills') {
            return Array.from(jobMatchSkills.values()).filter((ms) => ms.matchId === row.id);
          }
          if (k === 'job') {
            const j = jobs.get(row.jobId);
            return j ? project(j, s?.select) : null;
          }
          return null;
        });
      },
      findMany: async ({ where, select, include }: any) =>
        Array.from(jobMatches.values())
          .filter((m) => matchesBasicWhere(m, where))
          .sort((a, b) => b.overallScore - a.overallScore)
          .map((row) =>
            project(row, select, include, (k, s) => {
              if (k === 'skills') {
                return Array.from(jobMatchSkills.values()).filter((ms) => ms.matchId === row.id);
              }
              if (k === 'job') {
                const j = jobs.get(row.jobId);
                return j ? project(j, s?.select) : null;
              }
              return null;
            })
          ),
      upsert: async ({ where, create, update }: any) => {
        const { userId, tenantId, jobId } = where.userId_tenantId_jobId;
        const existing = Array.from(jobMatches.values()).find(
          (m) => m.userId === userId && m.tenantId === tenantId && m.jobId === jobId
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...create, createdAt: now, updatedAt: now };
        jobMatches.set(row.id, row);
        return row;
      },
    },
    jobMatchSkill: {
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [k, v] of jobMatchSkills) {
          if (v.matchId === where.matchId) {
            jobMatchSkills.delete(k);
            count++;
          }
        }
        return { count };
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const row = { id: crypto.randomUUID(), ...item, createdAt: new Date() };
          jobMatchSkills.set(row.id, row);
        }
        return { count: data.length };
      },
    },
    resumeTemplate: {
      findMany: async ({ where }: any = {}) =>
        Array.from(resumeTemplates.values())
          .filter((t) => matchesBasicWhere(t, where))
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      findUnique: async ({ where }: any) =>
        where.id
          ? resumeTemplates.get(where.id) ?? null
          : Array.from(resumeTemplates.values()).find((t) => t.templateKey === where.templateKey) ??
            null,
      upsert: async ({ where, create, update }: any) => {
        const existing = Array.from(resumeTemplates.values()).find(
          (t) => t.templateKey === where.templateKey
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return existing;
        }
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...create, createdAt: now, updatedAt: now };
        resumeTemplates.set(row.id, row);
        return row;
      },
    },
    generatedResume: {
      count: async ({ where }: any) =>
        Array.from(generatedResumes.values()).filter((r) => matchesBasicWhere(r, where)).length,
      findMany: async ({ where, include }: any) =>
        Array.from(generatedResumes.values())
          .filter((r) => matchesBasicWhere(r, where))
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map((row) =>
            project(row, undefined, include, (k, s) => {
              if (k === 'template') return resumeTemplates.get(row.templateId) ?? null;
              if (k === 'job') {
                const j = jobs.get(row.jobId);
                return j ? project(j, s?.select) : null;
              }
              if (k === 'exports') {
                return Array.from(resumeExports.values())
                  .filter((e) => e.generatedResumeId === row.id)
                  .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
              }
              return null;
            })
          ),
      findFirst: async ({ where, include }: any) => {
        const row = Array.from(generatedResumes.values()).find((r) => matchesBasicWhere(r, where));
        if (!row) return null;
        return project(row, undefined, include, (k, s) => {
          if (k === 'template') return resumeTemplates.get(row.templateId) ?? null;
          if (k === 'job') {
            const j = jobs.get(row.jobId);
            return j ? project(j, s?.select) : null;
          }
          if (k === 'exports') {
            return Array.from(resumeExports.values())
              .filter((e) => e.generatedResumeId === row.id)
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          }
          return null;
        });
      },
      create: async ({ data, include }: any) => {
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        generatedResumes.set(row.id, row);
        return project(row, undefined, include, (k, s) => {
          if (k === 'template') return resumeTemplates.get(row.templateId) ?? null;
          if (k === 'job') {
            const j = jobs.get(row.jobId);
            return j ? project(j, s?.select) : null;
          }
          if (k === 'exports') return [];
          return null;
        });
      },
      update: async ({ where, data, include }: any) => {
        const row = generatedResumes.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return project(row, undefined, include, (k, s) => {
          if (k === 'template') return resumeTemplates.get(row.templateId) ?? null;
          if (k === 'job') {
            const j = jobs.get(row.jobId);
            return j ? project(j, s?.select) : null;
          }
          if (k === 'exports') {
            return Array.from(resumeExports.values())
              .filter((e) => e.generatedResumeId === row.id)
              .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          }
          return null;
        });
      },
      delete: async ({ where }: any) => {
        const row = generatedResumes.get(where.id);
        generatedResumes.delete(where.id);
        for (const [k, v] of resumeGenerationHistories) {
          if (v.generatedResumeId === where.id) resumeGenerationHistories.delete(k);
        }
        for (const [k, v] of resumeExports) {
          if (v.generatedResumeId === where.id) resumeExports.delete(k);
        }
        return row;
      },
    },
    resumeGenerationHistory: {
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        resumeGenerationHistories.set(row.id, row);
        return row;
      },
      findMany: async ({ where }: any) =>
        Array.from(resumeGenerationHistories.values())
          .filter((h) => matchesBasicWhere(h, where))
          .sort((a, b) => b.versionNumber - a.versionNumber),
    },
    resumeExport: {
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        resumeExports.set(row.id, row);
        return row;
      },
      findMany: async ({ where }: any) =>
        Array.from(resumeExports.values())
          .filter((e) => matchesBasicWhere(e, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
      findFirst: async ({ where }: any) =>
        Array.from(resumeExports.values()).find((e) => matchesBasicWhere(e, where)) ?? null,
    },
    aIWorkflowExecution: {
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        aiWorkflowExecutions.set(row.id, row);
        return row;
      },
      findMany: async ({ where, select, skip, take }: any) => {
        const list = Array.from(aiWorkflowExecutions.values())
          .filter((e) => {
            if (!matchesBasicWhere(e, where)) return false;
            if (where?.createdAt?.gte && e.createdAt < where.createdAt.gte) return false;
            if (where?.createdAt?.lte && e.createdAt > where.createdAt.lte) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        const start = skip ?? 0;
        const sliced = take ? list.slice(start, start + take) : list.slice(start);
        return sliced.map((r) => project(r, select));
      },
      findFirst: async ({ where, select }: any) => {
        const row = Array.from(aiWorkflowExecutions.values()).find((e) => matchesBasicWhere(e, where));
        return row ? project(row, select) : null;
      },
      count: async ({ where }: any) =>
        Array.from(aiWorkflowExecutions.values()).filter((e) => matchesBasicWhere(e, where)).length,
    },
    aIUsageMetric: {
      upsert: async ({ where, create, update }: any) => {
        const key = where.tenantId_dateBucket_workflowType_modelName_environment;
        const existing = Array.from(aiUsageMetrics.values()).find(
          (m) =>
            m.tenantId === key.tenantId &&
            m.dateBucket === key.dateBucket &&
            m.workflowType === key.workflowType &&
            m.modelName === key.modelName &&
            m.environment === key.environment
        );
        if (existing) {
          for (const [k, v] of Object.entries(update)) {
            if (v && typeof v === 'object' && 'increment' in (v as any)) {
              existing[k] = (existing[k] ?? 0) + (v as any).increment;
            } else {
              existing[k] = v;
            }
          }
          existing.updatedAt = new Date();
          return existing;
        }
        const row = { id: crypto.randomUUID(), ...create, updatedAt: new Date() };
        aiUsageMetrics.set(row.id, row);
        return row;
      },
      findMany: async ({ where }: any) =>
        Array.from(aiUsageMetrics.values())
          .filter((m) => matchesBasicWhere(m, where))
          .sort((a, b) => a.dateBucket.localeCompare(b.dateBucket)),
    },
    aIEvaluationRun: {
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data, startedAt: new Date(), completedAt: null };
        aiEvaluationRuns.set(row.id, row);
        return row;
      },
      update: async ({ where, data, include }: any) => {
        const row = aiEvaluationRuns.get(where.id);
        Object.assign(row, data);
        return project(row, undefined, include, (k) =>
          k === 'results'
            ? Array.from(aiEvaluationResults.values()).filter((r) => r.runId === row.id)
            : null
        );
      },
      findMany: async ({ where, include, take }: any) =>
        Array.from(aiEvaluationRuns.values())
          .filter((r) => matchesBasicWhere(r, where))
          .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
          .slice(0, take ?? 30)
          .map((row) =>
            project(row, undefined, include, (k) =>
              k === 'results'
                ? Array.from(aiEvaluationResults.values()).filter((res) => res.runId === row.id)
                : null
            )
          ),
      findFirst: async ({ where, include }: any) => {
        const row = Array.from(aiEvaluationRuns.values()).find((r) => matchesBasicWhere(r, where));
        if (!row) return null;
        return project(row, undefined, include, (k) =>
          k === 'results'
            ? Array.from(aiEvaluationResults.values()).filter((res) => res.runId === row.id)
            : null
        );
      },
    },
    aIEvaluationResult: {
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        aiEvaluationResults.set(row.id, row);
        return row;
      },
    },
    greenhouseBoard: {
      findMany: async ({ where }: any = {}) =>
        Array.from(greenhouseBoards.values())
          .filter((b) => matchesBasicWhere(b, where))
          .sort((a, b) => a.companyName.localeCompare(b.companyName)),
      findUnique: async ({ where }: any) =>
        where.id
          ? greenhouseBoards.get(where.id) ?? null
          : Array.from(greenhouseBoards.values()).find((b) => b.boardToken === where.boardToken) ??
            null,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          id: crypto.randomUUID(),
          activeJobCount: 0,
          lastFetchedAt: null,
          lastSyncedAt: null,
          lastStatus: null,
          lastError: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        greenhouseBoards.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = greenhouseBoards.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      delete: async ({ where }: any) => {
        const row = greenhouseBoards.get(where.id);
        greenhouseBoards.delete(where.id);
        return row;
      },
    },
    externalJobMetadata: {
      findUnique: async ({ where, include }: any) => {
        let row: any = null;
        if (where.id) row = externalJobMetadatas.get(where.id) ?? null;
        else if (where.jobId)
          row =
            Array.from(externalJobMetadatas.values()).find((m) => m.jobId === where.jobId) ?? null;
        else if (where.provider_externalJobId) {
          const { provider, externalJobId } = where.provider_externalJobId;
          row =
            Array.from(externalJobMetadatas.values()).find(
              (m) => m.provider === provider && m.externalJobId === externalJobId
            ) ?? null;
        }
        if (!row) return null;
        return project(row, undefined, include, (k, s) =>
          k === 'job' ? (jobs.get(row.jobId) ? project(jobs.get(row.jobId), s?.select) : null) : null
        );
      },
      findMany: async ({ where, include }: any) =>
        Array.from(externalJobMetadatas.values())
          .filter((m) => matchesBasicWhere(m, where))
          .map((row) =>
            project(row, undefined, include, (k, s) =>
              k === 'job'
                ? jobs.get(row.jobId)
                  ? project(jobs.get(row.jobId), s?.select)
                  : null
                : null
            )
          ),
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        externalJobMetadatas.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = externalJobMetadatas.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    jobSource: {
      findMany: async () =>
        Array.from(jobSources.values()).sort((a, b) => a.displayName.localeCompare(b.displayName)),
      findUnique: async ({ where }: any) =>
        where.id
          ? jobSources.get(where.id) ?? null
          : Array.from(jobSources.values()).find((s) => s.name === where.name) ?? null,
      upsert: async ({ where, create, update }: any) => {
        let row = Array.from(jobSources.values()).find((s) => s.name === where.name);
        if (row) {
          Object.assign(row, update, { updatedAt: new Date() });
          return row;
        }
        const now = new Date();
        row = {
          id: crypto.randomUUID(),
          ...create,
          configuration: create.configuration ?? null,
          lastSyncedAt: create.lastSyncedAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
        jobSources.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = where.id
          ? jobSources.get(where.id)
          : Array.from(jobSources.values()).find((s) => s.name === where.name);
        if (!row) throw new Error('JobSource not found');
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    savedJob: {
      findMany: async ({ where, select, include }: any) =>
        Array.from(savedJobs.values())
          .filter((s) => matchesBasicWhere(s, where))
          .sort((a, b) => b.savedAt.getTime() - a.savedAt.getTime())
          .map((row) =>
            project(row, select, include, (k) => {
              if (k === 'job') return jobs.get(row.jobId) ?? null;
              return null;
            })
          ),
      findUnique: async ({ where, select }: any) => {
        const { userId, tenantId, jobId } = where.userId_tenantId_jobId;
        const row = Array.from(savedJobs.values()).find(
          (s) => s.userId === userId && s.tenantId === tenantId && s.jobId === jobId
        );
        return row ? project(row, select) : null;
      },
      upsert: async ({ where, create, update, include }: any) => {
        const { userId, tenantId, jobId } = where.userId_tenantId_jobId;
        let row = Array.from(savedJobs.values()).find(
          (s) => s.userId === userId && s.tenantId === tenantId && s.jobId === jobId
        );
        if (row) {
          Object.assign(row, update);
        } else {
          row = {
            id: crypto.randomUUID(),
            ...create,
            savedAt: new Date(),
          };
          savedJobs.set(row.id, row);
        }
        return project(row, undefined, include, (k) => (k === 'job' ? jobs.get(row.jobId) ?? null : null));
      },
      update: async ({ where, data, include }: any) => {
        const row = savedJobs.get(where.id);
        Object.assign(row, data);
        return project(row, undefined, include, (k) => (k === 'job' ? jobs.get(row.jobId) ?? null : null));
      },
      delete: async ({ where }: any) => {
        const row = savedJobs.get(where.id);
        savedJobs.delete(where.id);
        return row;
      },
    },
    jobAlert: {
      findMany: async ({ where }: any) =>
        Array.from(jobAlerts.values())
          .filter((a) => matchesBasicWhere(a, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
      findFirst: async ({ where, select }: any) => {
        const row = Array.from(jobAlerts.values()).find((a) => matchesBasicWhere(a, where));
        return row ? project(row, select) : null;
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        jobAlerts.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = jobAlerts.get(where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      delete: async ({ where }: any) => {
        const row = jobAlerts.get(where.id);
        jobAlerts.delete(where.id);
        return row;
      },
    },
    jobIngestionLog: {
      findMany: async ({ where, take }: any) =>
        Array.from(jobIngestionLogs.values())
          .filter((l) => matchesBasicWhere(l, where))
          .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
          .slice(0, take ?? 30),
      findUnique: async ({ where }: any) => jobIngestionLogs.get(where.id) ?? null,
      create: async ({ data }: any) => {
        const row = {
          id: crypto.randomUUID(),
          tenantId: data.tenantId ?? null,
          sourceName: data.sourceName,
          status: data.status ?? 'RUNNING',
          jobsFound: data.jobsFound ?? 0,
          jobsCreated: data.jobsCreated ?? 0,
          duplicatesSkipped: data.duplicatesSkipped ?? 0,
          errorMessage: data.errorMessage ?? null,
          startedAt: new Date(),
          completedAt: null,
        };
        jobIngestionLogs.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = jobIngestionLogs.get(where.id);
        Object.assign(row, data);
        return row;
      },
    },
    jobNotification: {
      findMany: async ({ where, include, take }: any) =>
        Array.from(jobNotifications.values())
          .filter((n) => matchesBasicWhere(n, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, take ?? 30)
          .map((row) =>
            project(row, undefined, include, (k) => (k === 'job' ? jobs.get(row.jobId) ?? null : null))
          ),
      findUnique: async ({ where, select }: any) => {
        const { userId, tenantId, jobId } = where.userId_tenantId_jobId;
        const row = Array.from(jobNotifications.values()).find(
          (n) => n.userId === userId && n.tenantId === tenantId && n.jobId === jobId
        );
        return row ? project(row, select) : null;
      },
      findFirst: async ({ where, select }: any) => {
        const row = Array.from(jobNotifications.values()).find((n) => matchesBasicWhere(n, where));
        return row ? project(row, select) : null;
      },
      create: async ({ data }: any) => {
        const row = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        jobNotifications.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = jobNotifications.get(where.id);
        Object.assign(row, data);
        return row;
      },
    },
    $transaction: async (input: any) => {
      if (typeof input === 'function') {
        return input(delegate);
      }
      if (Array.isArray(input)) {
        return Promise.all(input);
      }
      throw new Error('Unsupported transaction input');
    },
    $disconnect: async () => undefined,
  };

  return {
    prisma: delegate as unknown as PrismaClient,
    seedNotification: (data) => {
      const row = {
        id: crypto.randomUUID(),
        tenantId: data.tenantId,
        userId: data.userId,
        title: data.title,
        message: data.message,
        type: (data.type ?? 'INFO') as NotificationType,
        readAt: null,
        createdAt: new Date(),
      };
      notifications.set(row.id, row);
      return row;
    },
    getPasswordResetTokens: () => Array.from(passwordResetTokens.values()),
    getRefreshTokens: () => Array.from(refreshTokens.values()),
    getResumeExtractions: () => Array.from(resumeExtractions.values()),
  };
}
