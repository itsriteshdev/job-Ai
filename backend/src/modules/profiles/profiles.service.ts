import type { PrismaClient } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import type {
  CompletionSectionDTO,
  ProfileCompletionDTO,
  ProfileDTO,
} from './profiles.types';
import type { UpdateProfileInput } from './profiles.schema';

/**
 * Computes weighted candidate profile completion strictly from verified user data.
 * Weights: Personal Info 15%, Summary 10%, Education 15%, Skills 20%, Experience 15%, Projects 15%, Certifications 10%.
 * Unconfirmed AI-extracted drafts and unverified skills are intentionally excluded.
 */
export async function calculateProfileCompletion(
  prisma: PrismaClient,
  userId: string,
  tenantId: string
): Promise<ProfileCompletionDTO> {
  const [
    user,
    userProfile,
    candidateProfile,
    educationCount,
    verifiedSkillsCount,
    experienceCount,
    projectCount,
    certificationCount,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    }),
    prisma.userProfile.findUnique({
      where: { userId },
      select: { headline: true, phone: true, location: true, bio: true },
    }),
    prisma.candidateProfile.findUnique({
      where: { userId },
      select: {
        phone: true,
        location: true,
        headline: true,
        linkedinUrl: true,
        githubUrl: true,
        portfolioUrl: true,
        professionalSummary: true,
      },
    }),
    prisma.education.count({ where: { userId, tenantId } }),
    prisma.candidateSkill.count({ where: { userId, tenantId, isVerified: true } }),
    prisma.experience.count({ where: { userId, tenantId } }),
    prisma.project.count({ where: { userId, tenantId } }),
    prisma.certification.count({ where: { userId, tenantId } }),
  ]);

  const name = user?.name ?? '';
  const phone = candidateProfile?.phone ?? userProfile?.phone ?? '';
  const location = candidateProfile?.location ?? userProfile?.location ?? '';
  const headline = candidateProfile?.headline ?? userProfile?.headline ?? '';
  const summary = candidateProfile?.professionalSummary ?? userProfile?.bio ?? '';
  const hasSocial = Boolean(
    candidateProfile?.linkedinUrl ||
      candidateProfile?.githubUrl ||
      candidateProfile?.portfolioUrl
  );

  // Personal info (15%): name, phone, location, headline, at least one social/portfolio link
  const personalChecks = [
    Boolean(name.trim()),
    Boolean(phone.trim()),
    Boolean(location.trim()),
    Boolean(headline.trim()),
    hasSocial,
  ];
  const personalFilled = personalChecks.filter(Boolean).length;
  const personalEarned = Math.round((personalFilled / personalChecks.length) * 15);
  const personalCompleted = personalFilled === personalChecks.length;

  // Professional summary (10%): meaningful summary (>= 30 chars)
  const summaryLength = summary.trim().length;
  const summaryCompleted = summaryLength >= 30;
  const summaryEarned = summaryCompleted ? 10 : summaryLength > 0 ? 5 : 0;

  // Education (15%)
  const educationCompleted = educationCount > 0;
  const educationEarned = educationCompleted ? 15 : 0;

  // Skills (20%): counts ONLY user-verified skills (full 20% at >= 3 verified skills)
  const skillsCompleted = verifiedSkillsCount >= 3;
  const skillsEarned =
    verifiedSkillsCount >= 3 ? 20 : verifiedSkillsCount === 2 ? 14 : verifiedSkillsCount === 1 ? 8 : 0;

  // Experience (15%)
  const experienceCompleted = experienceCount > 0;
  const experienceEarned = experienceCompleted ? 15 : 0;

  // Projects (15%)
  const projectsCompleted = projectCount > 0;
  const projectsEarned = projectsCompleted ? 15 : 0;

  // Certifications (10%)
  const certificationsCompleted = certificationCount > 0;
  const certificationsEarned = certificationsCompleted ? 10 : 0;

  const sections: CompletionSectionDTO[] = [
    {
      key: 'personalInfo',
      label: 'Personal information',
      weight: 15,
      earned: personalEarned,
      completed: personalCompleted,
      detail: `${personalFilled}/${personalChecks.length} core details filled`,
      path: '/dashboard/profile',
    },
    {
      key: 'professionalSummary',
      label: 'Professional summary',
      weight: 10,
      earned: summaryEarned,
      completed: summaryCompleted,
      detail: summaryCompleted
        ? 'Summary ready'
        : summaryLength > 0
          ? 'Add a bit more detail (30+ characters)'
          : 'Not added yet',
      path: '/dashboard/profile',
    },
    {
      key: 'education',
      label: 'Education',
      weight: 15,
      earned: educationEarned,
      completed: educationCompleted,
      detail: educationCompleted
        ? `${educationCount} record${educationCount === 1 ? '' : 's'} added`
        : 'Add at least one degree or qualification',
      path: '/dashboard/profile?tab=education',
    },
    {
      key: 'skills',
      label: 'Verified skills',
      weight: 20,
      earned: skillsEarned,
      completed: skillsCompleted,
      detail: `${verifiedSkillsCount} verified skill${verifiedSkillsCount === 1 ? '' : 's'} (3+ recommended)`,
      path: '/dashboard/profile?tab=skills',
    },
    {
      key: 'experience',
      label: 'Experience',
      weight: 15,
      earned: experienceEarned,
      completed: experienceCompleted,
      detail: experienceCompleted
        ? `${experienceCount} role${experienceCount === 1 ? '' : 's'} added`
        : 'Add internships, freelance, or full-time roles',
      path: '/dashboard/profile?tab=experience',
    },
    {
      key: 'projects',
      label: 'Projects',
      weight: 15,
      earned: projectsEarned,
      completed: projectsCompleted,
      detail: projectsCompleted
        ? `${projectCount} project${projectCount === 1 ? '' : 's'} added`
        : 'Showcase academic or personal projects',
      path: '/dashboard/profile?tab=projects',
    },
    {
      key: 'certifications',
      label: 'Certifications',
      weight: 10,
      earned: certificationsEarned,
      completed: certificationsCompleted,
      detail: certificationsCompleted
        ? `${certificationCount} certification${certificationCount === 1 ? '' : 's'} added`
        : 'Add verified certificates or credentials',
      path: '/dashboard/profile?tab=certifications',
    },
  ];

  const percentage = Math.min(
    100,
    sections.reduce((total, section) => total + section.earned, 0)
  );
  const completedSections = sections.filter((s) => s.completed).length;
  const missingItems = sections
    .filter((s) => !s.completed)
    .map((s) => `${s.label} (${s.weight}%)`);

  const fields: ProfileCompletionDTO['fields'] = [
    { key: 'name', label: 'Full name', completed: Boolean(name.trim()) },
    { key: 'headline', label: 'Professional headline', completed: Boolean(headline.trim()) },
    { key: 'phone', label: 'Phone number', completed: Boolean(phone.trim()) },
    { key: 'location', label: 'Location', completed: Boolean(location.trim()) },
    { key: 'bio', label: 'Professional summary', completed: summaryLength > 0 },
  ];

  return {
    percentage,
    completedSections,
    totalSections: sections.length,
    sections,
    missingItems,
    completedCount: completedSections,
    totalCount: sections.length,
    fields,
  };
}

export class ProfilesService {
  constructor(private readonly prisma: PrismaClient) {}

  async getCompletion(userId: string, tenantId: string): Promise<ProfileCompletionDTO> {
    return calculateProfileCompletion(this.prisma, userId, tenantId);
  }

  async getProfile(userId: string, tenantId: string): Promise<ProfileDTO> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        profile: {
          select: {
            id: true,
            headline: true,
            phone: true,
            location: true,
            bio: true,
            updatedAt: true,
          },
        },
        candidateProfile: {
          select: {
            id: true,
            tenantId: true,
            phone: true,
            location: true,
            linkedinUrl: true,
            githubUrl: true,
            portfolioUrl: true,
            headline: true,
            professionalSummary: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!user) {
      throw ApiError.notFound('User account not found.');
    }

    const legacy = user.profile;
    const candidate =
      user.candidateProfile ??
      (await this.prisma.candidateProfile.create({
        data: {
          userId,
          tenantId,
          headline: legacy?.headline ?? null,
          phone: legacy?.phone ?? null,
          location: legacy?.location ?? null,
          professionalSummary: legacy?.bio ?? null,
        },
        select: {
          id: true,
          tenantId: true,
          phone: true,
          location: true,
          linkedinUrl: true,
          githubUrl: true,
          portfolioUrl: true,
          headline: true,
          professionalSummary: true,
          updatedAt: true,
        },
      }));

    const completion = await calculateProfileCompletion(this.prisma, userId, tenantId);
    const summary = candidate.professionalSummary ?? legacy?.bio ?? '';

    return {
      id: candidate.id,
      userId: user.id,
      tenantId: candidate.tenantId,
      name: user.name,
      email: user.email,
      headline: candidate.headline ?? legacy?.headline ?? '',
      phone: candidate.phone ?? legacy?.phone ?? '',
      location: candidate.location ?? legacy?.location ?? '',
      linkedinUrl: candidate.linkedinUrl ?? '',
      githubUrl: candidate.githubUrl ?? '',
      portfolioUrl: candidate.portfolioUrl ?? '',
      bio: summary,
      professionalSummary: summary,
      completion,
      updatedAt: candidate.updatedAt,
    };
  }

  async updateProfile(
    userId: string,
    tenantId: string,
    input: UpdateProfileInput
  ): Promise<ProfileDTO> {
    const resolvedSummary =
      input.professionalSummary !== undefined && input.professionalSummary !== null
        ? input.professionalSummary
        : input.bio ?? null;

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: { name: input.name },
        select: { id: true, name: true, email: true },
      });

      // Keep Phase 1 UserProfile synchronized for full backward compatibility
      await tx.userProfile.upsert({
        where: { userId },
        create: {
          userId,
          headline: input.headline ?? null,
          phone: input.phone ?? null,
          location: input.location ?? null,
          bio: resolvedSummary,
        },
        update: {
          headline: input.headline ?? null,
          phone: input.phone ?? null,
          location: input.location ?? null,
          bio: resolvedSummary,
        },
      });

      const candidate = await tx.candidateProfile.upsert({
        where: { userId },
        create: {
          userId,
          tenantId,
          headline: input.headline ?? null,
          phone: input.phone ?? null,
          location: input.location ?? null,
          linkedinUrl: input.linkedinUrl ?? null,
          githubUrl: input.githubUrl ?? null,
          portfolioUrl: input.portfolioUrl ?? null,
          professionalSummary: resolvedSummary,
        },
        update: {
          headline: input.headline ?? null,
          phone: input.phone ?? null,
          location: input.location ?? null,
          linkedinUrl: input.linkedinUrl ?? null,
          githubUrl: input.githubUrl ?? null,
          portfolioUrl: input.portfolioUrl ?? null,
          professionalSummary: resolvedSummary,
        },
        select: {
          id: true,
          tenantId: true,
          phone: true,
          location: true,
          linkedinUrl: true,
          githubUrl: true,
          portfolioUrl: true,
          headline: true,
          professionalSummary: true,
          updatedAt: true,
        },
      });

      return { user, candidate };
    });

    const completion = await calculateProfileCompletion(this.prisma, userId, tenantId);
    const summary = result.candidate.professionalSummary ?? '';

    return {
      id: result.candidate.id,
      userId: result.user.id,
      tenantId: result.candidate.tenantId,
      name: result.user.name,
      email: result.user.email,
      headline: result.candidate.headline ?? '',
      phone: result.candidate.phone ?? '',
      location: result.candidate.location ?? '',
      linkedinUrl: result.candidate.linkedinUrl ?? '',
      githubUrl: result.candidate.githubUrl ?? '',
      portfolioUrl: result.candidate.portfolioUrl ?? '',
      bio: summary,
      professionalSummary: summary,
      completion,
      updatedAt: result.candidate.updatedAt,
    };
  }
}
