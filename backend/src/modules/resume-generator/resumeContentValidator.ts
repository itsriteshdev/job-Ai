import { normalizeSkill } from '../job-matching/skillNormalization';
import { DEFAULT_SECTION_ORDER } from './resumeGenerator.schema';
import type {
  JobContextSnapshot,
  ResumeContent,
  ResumeSkillsGroup,
  VerifiedCandidateSnapshot,
} from './resumeGenerator.types';

export interface ContentValidationOutcome {
  content: ResumeContent;
  warnings: string[];
}

function formatIsoMonth(date: Date | null): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 7);
}

function extractNumbersAndPercents(text: string): string[] {
  const matches = text.match(/\b\d+(?:\.\d+)?%?\b/g);
  return matches ?? [];
}

function categorizeVerifiedSkill(
  name: string,
  profileCategory: string
): keyof ResumeSkillsGroup {
  const normCat = normalizeSkill(name).category;
  const cat = (normCat ?? profileCategory).toUpperCase();

  if (cat === 'PROGRAMMING_LANGUAGE') return 'programmingLanguages';
  if (cat === 'FRAMEWORK' || cat === 'LIBRARY') return 'frameworks';
  if (cat === 'DATABASE') return 'databases';
  if (cat === 'CLOUD') return 'cloudTechnologies';
  if (cat === 'TOOL' || cat === 'DEVELOPER_TOOL' || cat === 'TESTING_TOOL') return 'developerTools';
  if (cat === 'SOFT_SKILL') return 'softSkills';
  return 'otherTechnicalSkills';
}

function buildVerifiedSkillLookup(candidate: VerifiedCandidateSnapshot): {
  allowedNormalized: Set<string>;
  canonicalDisplay: Map<string, { display: string; bucket: keyof ResumeSkillsGroup }>;
} {
  const allowedNormalized = new Set<string>();
  const canonicalDisplay = new Map<string, { display: string; bucket: keyof ResumeSkillsGroup }>();

  for (const s of candidate.skills.filter((sk) => sk.isVerified)) {
    const norm = normalizeSkill(s.name);
    allowedNormalized.add(norm.normalized);
    if (!canonicalDisplay.has(norm.normalized)) {
      canonicalDisplay.set(norm.normalized, {
        display: s.name.trim(),
        bucket: categorizeVerifiedSkill(s.name, s.category),
      });
    }
  }

  return { allowedNormalized, canonicalDisplay };
}

function prioritizeSkillsForJob(
  skills: string[],
  jobSkillNorms: Set<string>
): string[] {
  const seen = new Set<string>();
  const unique = skills.filter((s) => {
    const key = s.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return unique.sort((a, b) => {
    const aHit = jobSkillNorms.has(normalizeSkill(a).normalized) ? 0 : 1;
    const bHit = jobSkillNorms.has(normalizeSkill(b).normalized) ? 0 : 1;
    return aHit - bHit;
  });
}

/**
 * Deterministic factuality / anti-hallucination validator.
 * Anchors contact details, companies, dates, degrees, certifications, and skills
 * strictly to verified candidate records, stripping unverified skills and flagging
 * any invented numeric claims/metrics.
 */
export function validateAndAssembleResumeContent(
  candidate: VerifiedCandidateSnapshot,
  jobContext: JobContextSnapshot,
  aiDraft: Partial<ResumeContent>
): ContentValidationOutcome {
  const warnings: string[] = [];
  const jobSkillNorms = new Set(
    jobContext.requiredSkills.map((s) => normalizeSkill(s.skillName).normalized)
  );
  const { allowedNormalized, canonicalDisplay } = buildVerifiedSkillLookup(candidate);

  // 1. Personal Info — STRICTLY anchored to verified candidate snapshot (never AI-invented)
  const personalInfo: ResumeContent['personalInfo'] = {
    fullName: candidate.fullName,
    email: candidate.email,
    phone: candidate.phone ?? null,
    location: candidate.location ?? null,
    linkedinUrl: candidate.linkedinUrl ?? null,
    githubUrl: candidate.githubUrl ?? null,
    portfolioUrl: candidate.portfolioUrl ?? null,
    headline: candidate.headline ?? null,
  };

  // 2. Skills — ONLY verified candidate skills allowed; remove any hallucinated/unverified skills
  const grouped: ResumeSkillsGroup = {
    programmingLanguages: [],
    frameworks: [],
    databases: [],
    developerTools: [],
    cloudTechnologies: [],
    otherTechnicalSkills: [],
    softSkills: [],
  };

  const seenAdded = new Set<string>();
  const aiSkills = aiDraft.skills;
  if (aiSkills) {
    const bucketKeys: Array<keyof ResumeSkillsGroup> = [
      'programmingLanguages',
      'frameworks',
      'databases',
      'developerTools',
      'cloudTechnologies',
      'otherTechnicalSkills',
      'softSkills',
    ];
    for (const bucket of bucketKeys) {
      for (const rawSkill of aiSkills[bucket] ?? []) {
        const norm = normalizeSkill(rawSkill);
        if (!allowedNormalized.has(norm.normalized)) {
          warnings.push(
            `Removed unverified or unsupported skill "${rawSkill}" that is not verified in your profile.`
          );
          continue;
        }
        if (seenAdded.has(norm.normalized)) continue;
        seenAdded.add(norm.normalized);
        const info = canonicalDisplay.get(norm.normalized)!;
        grouped[info.bucket].push(info.display);
      }
    }
  }

  // Ensure relevant verified skills aren't accidentally dropped by AI
  for (const [normKey, info] of canonicalDisplay.entries()) {
    if (seenAdded.has(normKey)) continue;
    if (jobSkillNorms.has(normKey) || !aiSkills) {
      seenAdded.add(normKey);
      grouped[info.bucket].push(info.display);
    }
  }

  // If AI provided no skills at all, include all verified skills
  const totalAdded = Object.values(grouped).reduce((acc, arr) => acc + arr.length, 0);
  if (totalAdded === 0) {
    for (const [, info] of canonicalDisplay.entries()) {
      grouped[info.bucket].push(info.display);
    }
  }

  (Object.keys(grouped) as Array<keyof ResumeSkillsGroup>).forEach((k) => {
    grouped[k] = prioritizeSkillsForJob(grouped[k], jobSkillNorms);
  });

  // 3. Experience — STRICTLY anchored to verified companies, titles, dates, and employment types
  const aiExpByKey = new Map<string, { responsibilities?: string[]; achievements?: string[] }>();
  for (const e of aiDraft.experience ?? []) {
    aiExpByKey.set(`${e.company.toLowerCase()}::${e.jobTitle.toLowerCase()}`, {
      responsibilities: e.responsibilities,
      achievements: e.achievements,
    });
  }

  const experience = candidate.experiences.map((orig) => {
    const key = `${orig.company.toLowerCase()}::${orig.jobTitle.toLowerCase()}`;
    const rewritten = aiExpByKey.get(key);
    const origCorpus = `${orig.responsibilities.join(' ')} ${orig.achievements.join(' ')}`;
    const origNumbers = new Set(extractNumbersAndPercents(origCorpus));

    const checkMetrics = (lines: string[], fieldLabel: string): string[] =>
      lines.filter((line) => {
        const nums = extractNumbersAndPercents(line);
        const invented = nums.filter((n) => !origNumbers.has(n));
        if (invented.length > 0) {
          warnings.push(
            `Flagged potential fabricated metric (${invented.join(', ')}) in ${orig.company} ${fieldLabel}; kept original verified text instead.`
          );
          return false;
        }
        return true;
      });

    let responsibilities = orig.responsibilities;
    if (rewritten?.responsibilities?.length) {
      const checked = checkMetrics(rewritten.responsibilities, 'responsibilities');
      if (checked.length === rewritten.responsibilities.length) {
        responsibilities = checked;
      }
    }

    let achievements = orig.achievements;
    if (rewritten?.achievements?.length) {
      const checked = checkMetrics(rewritten.achievements, 'achievements');
      if (checked.length === rewritten.achievements.length) {
        achievements = checked;
      }
    }

    return {
      company: orig.company,
      jobTitle: orig.jobTitle,
      employmentType: orig.employmentType,
      location: orig.location ?? null,
      startDate: formatIsoMonth(orig.startDate) ?? '',
      endDate: orig.isCurrent ? null : formatIsoMonth(orig.endDate),
      isCurrent: orig.isCurrent,
      responsibilities,
      achievements,
      technologies: orig.technologies,
    };
  });

  // Flag if AI returned experience for a company not in candidate profile
  for (const e of aiDraft.experience ?? []) {
    const exists = candidate.experiences.some(
      (o) =>
        o.company.toLowerCase() === e.company.toLowerCase() &&
        o.jobTitle.toLowerCase() === e.jobTitle.toLowerCase()
    );
    if (!exists) {
      warnings.push(
        `Ignored fabricated or unmatched experience entry "${e.jobTitle} at ${e.company}".`
      );
    }
  }

  // 4. Projects — strictly verified projects, sorted by relevance to job skills
  const aiProjByName = new Map<string, { description?: string; achievements?: string[] }>();
  for (const p of aiDraft.projects ?? []) {
    aiProjByName.set(p.name.toLowerCase(), {
      description: p.description,
      achievements: p.achievements,
    });
  }

  const projects = [...candidate.projects]
    .sort((a, b) => {
      const aScore = a.technologies.filter((t) =>
        jobSkillNorms.has(normalizeSkill(t).normalized)
      ).length;
      const bScore = b.technologies.filter((t) =>
        jobSkillNorms.has(normalizeSkill(t).normalized)
      ).length;
      return bScore - aScore;
    })
    .map((orig) => {
      const rewritten = aiProjByName.get(orig.name.toLowerCase());
      const origCorpus = `${orig.description} ${orig.achievements.join(' ')}`;
      const origNumbers = new Set(extractNumbersAndPercents(origCorpus));

      let description = orig.description;
      if (rewritten?.description?.trim()) {
        const invented = extractNumbersAndPercents(rewritten.description).filter(
          (n) => !origNumbers.has(n)
        );
        if (invented.length > 0) {
          warnings.push(
            `Flagged potential fabricated metric (${invented.join(', ')}) in project "${orig.name}"; kept verified description.`
          );
        } else {
          description = rewritten.description.trim();
        }
      }

      let achievements = orig.achievements;
      if (rewritten?.achievements?.length) {
        const inventedFound = rewritten.achievements.some((line) =>
          extractNumbersAndPercents(line).some((n) => !origNumbers.has(n))
        );
        if (inventedFound) {
          warnings.push(
            `Flagged potential fabricated metric in project "${orig.name}" achievements; kept verified entries.`
          );
        } else {
          achievements = rewritten.achievements;
        }
      }

      return {
        name: orig.name,
        description,
        role: orig.role ?? null,
        technologies: orig.technologies,
        achievements,
        githubUrl: orig.githubUrl ?? null,
        liveUrl: orig.liveUrl ?? null,
      };
    });

  for (const p of aiDraft.projects ?? []) {
    if (!candidate.projects.some((o) => o.name.toLowerCase() === p.name.toLowerCase())) {
      warnings.push(`Ignored unmatched or fabricated project "${p.name}".`);
    }
  }

  // 5. Education & Certifications — strictly copied from verified profile (never AI-modified)
  const education = candidate.educations.map((e) => ({
    institution: e.institution,
    degree: e.degree,
    specialization: e.specialization ?? null,
    startYear: e.startYear,
    endYear: e.isCurrent ? null : e.endYear ?? null,
    isCurrent: e.isCurrent,
    grade: e.grade ?? null,
  }));

  const certifications = candidate.certifications.map((c) => ({
    name: c.name,
    issuingOrganization: c.issuingOrganization,
    issueDate: formatIsoMonth(c.issueDate) ?? '',
    credentialId: c.credentialId ?? null,
    credentialUrl: c.credentialUrl ?? null,
  }));

  // 6. Summary — prefer AI summary if factual (no invented numeric claims), else candidate summary
  let professionalSummary = (candidate.professionalSummary ?? '').trim();
  const aiSummary = (aiDraft.professionalSummary ?? '').trim();
  if (aiSummary) {
    const candidateCorpus = [
      candidate.professionalSummary ?? '',
      candidate.headline ?? '',
      ...candidate.experiences.flatMap((e) => [...e.responsibilities, ...e.achievements]),
      ...candidate.projects.flatMap((p) => [p.description, ...p.achievements]),
      ...candidate.skills.filter((s) => s.isVerified && s.yearsExperience !== null).map((s) => `${s.yearsExperience}`),
    ].join(' ');
    const allowedNumbers = new Set(extractNumbersAndPercents(candidateCorpus));
    const inventedSummaryNums = extractNumbersAndPercents(aiSummary).filter(
      (n) => !allowedNumbers.has(n)
    );
    if (inventedSummaryNums.length > 0) {
      warnings.push(
        `Summary contained unverified numeric claims (${inventedSummaryNums.join(', ')}); please review carefully.`
      );
    }
    professionalSummary = aiSummary;
  }

  return {
    content: {
      personalInfo,
      professionalSummary,
      skills: grouped,
      experience,
      projects,
      education,
      certifications,
      optionalSections: [],
      sectionOrder: [...DEFAULT_SECTION_ORDER],
    },
    warnings,
  };
}
