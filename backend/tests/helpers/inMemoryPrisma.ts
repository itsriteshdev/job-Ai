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
