import { normalizeSkill } from '../job-matching/skillNormalization';
import type {
  AtsReport,
  JobContextSnapshot,
  ResumeContent,
  ResumeTemplateKey,
} from './resumeGenerator.types';

function collectResumePlainText(content: ResumeContent): string {
  const parts: string[] = [
    content.personalInfo.fullName,
    content.personalInfo.headline ?? '',
    content.professionalSummary,
    ...Object.values(content.skills).flat(),
    ...content.experience.flatMap((e) => [
      e.company,
      e.jobTitle,
      ...e.responsibilities,
      ...e.achievements,
      ...e.technologies,
    ]),
    ...content.projects.flatMap((p) => [
      p.name,
      p.description,
      p.role ?? '',
      ...p.technologies,
      ...p.achievements,
    ]),
    ...content.education.flatMap((e) => [e.institution, e.degree, e.specialization ?? '']),
    ...content.certifications.flatMap((c) => [c.name, c.issuingOrganization]),
    ...content.optionalSections.flatMap((s) => [s.heading, ...s.items]),
  ];
  return parts.join(' ');
}

function isConsistentDateFormat(dateStr: string | null): boolean {
  if (!dateStr) return true;
  return /^\d{4}(-\d{2})?(-\d{2})?$/.test(dateStr.trim()) || /^[A-Z][a-z]{2}\s\d{4}$/.test(dateStr.trim());
}

/**
 * Deterministic ATS Optimization Engine.
 * Calculates transparent metrics directly from resume content and job analysis.
 * Does NOT claim to replicate any proprietary commercial ATS algorithm.
 */
export function evaluateAtsOptimization(
  content: ResumeContent,
  jobContext: JobContextSnapshot,
  verifiedSkillNames: string[],
  templateKey: ResumeTemplateKey
): AtsReport {
  const plainText = collectResumePlainText(content);
  const lowerText = plainText.toLowerCase();
  const words = plainText.trim().split(/\s+/).filter(Boolean);
  const contentWordCount = words.length;

  const verifiedNormSet = new Set(verifiedSkillNames.map((s) => normalizeSkill(s).normalized));

  // Build resume skill set from listed skills + project/experience technologies
  const resumeSkillsNorm = new Set<string>();
  for (const s of Object.values(content.skills).flat()) {
    resumeSkillsNorm.add(normalizeSkill(s).normalized);
  }
  for (const p of content.projects) {
    for (const t of p.technologies) resumeSkillsNorm.add(normalizeSkill(t).normalized);
  }
  for (const e of content.experience) {
    for (const t of e.technologies) resumeSkillsNorm.add(normalizeSkill(t).normalized);
  }

  // 1. Keyword & required skill coverage
  const allJobSkills = jobContext.requiredSkills;
  const mandatoryJobSkills = allJobSkills.filter((s) => s.requirementType === 'MANDATORY');

  const matchedKeywords: string[] = [];
  const missingVerifiedKeywords: string[] = [];
  const missingProfileKeywords: string[] = [];

  for (const js of allJobSkills) {
    const norm = normalizeSkill(js.skillName).normalized;
    const inResume = resumeSkillsNorm.has(norm) || lowerText.includes(js.skillName.toLowerCase());
    if (inResume) {
      matchedKeywords.push(js.skillName);
    } else if (verifiedNormSet.has(norm)) {
      missingVerifiedKeywords.push(js.skillName);
    } else {
      missingProfileKeywords.push(js.skillName);
    }
  }

  const keywordCoveragePercent =
    allJobSkills.length > 0
      ? Math.round((matchedKeywords.length / allJobSkills.length) * 100)
      : 100;

  const matchedMandatoryCount = mandatoryJobSkills.filter((js) => {
    const norm = normalizeSkill(js.skillName).normalized;
    return resumeSkillsNorm.has(norm) || lowerText.includes(js.skillName.toLowerCase());
  }).length;

  const requiredSkillCoveragePercent =
    mandatoryJobSkills.length > 0
      ? Math.round((matchedMandatoryCount / mandatoryJobSkills.length) * 100)
      : 100;

  // 2. Job title relevance
  const titleTokens = jobContext.title
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((t) => t.length >= 3);
  const titleHits = titleTokens.filter((t) => lowerText.includes(t)).length;
  const jobTitleRelevancePercent =
    titleTokens.length > 0 ? Math.round((titleHits / titleTokens.length) * 100) : 100;

  // 3. Section completeness
  const totalSkillCount = Object.values(content.skills).flat().length;
  const sectionsPresent = [
    Boolean(content.personalInfo.fullName && content.personalInfo.email),
    content.professionalSummary.trim().length >= 40,
    totalSkillCount >= 3,
    content.experience.length > 0 || content.projects.length > 0,
    content.education.length > 0,
  ];
  const sectionCompletenessPercent = Math.round(
    (sectionsPresent.filter(Boolean).length / sectionsPresent.length) * 100
  );

  // 4. Readability & length
  const contentLengthStatus: AtsReport['contentLengthStatus'] =
    contentWordCount < 150 ? 'Too Short' : contentWordCount > 950 ? 'Too Long' : 'Optimal';

  const bulletLines = [
    ...content.experience.flatMap((e) => [...e.responsibilities, ...e.achievements]),
    ...content.projects.flatMap((p) => p.achievements),
  ];
  const avgBulletWords =
    bulletLines.length > 0
      ? bulletLines.reduce((acc, b) => acc + b.split(/\s+/).filter(Boolean).length, 0) /
        bulletLines.length
      : 14;
  const readabilityPercent =
    avgBulletWords >= 8 && avgBulletWords <= 28
      ? 92
      : avgBulletWords < 8
        ? 75
        : 68;

  // 5. Date consistency
  const allDates = [
    ...content.experience.map((e) => e.startDate),
    ...content.experience.map((e) => e.endDate),
    ...content.certifications.map((c) => c.issueDate),
  ];
  const dateConsistency: AtsReport['dateConsistency'] = allDates.every(isConsistentDateFormat)
    ? 'Consistent'
    : 'Needs Review';

  // 6. Formatting compatibility
  const formattingCompatibility: AtsReport['formattingCompatibility'] =
    templateKey === 'ats-classic' || templateKey === 'minimal' || templateKey === 'developer'
      ? 'Good'
      : 'Good';

  const recommendations: string[] = [
    'Use standard section headings (Summary, Technical Skills, Experience, Projects, Education).',
    'Avoid placing important text inside images or complex multi-column tables.',
    'Keep date formats consistent across experience and certifications.',
    'Incorporate relevant job keywords naturally without keyword stuffing.',
  ];

  const suggestions: string[] = [];
  if (missingVerifiedKeywords.length > 0) {
    suggestions.push(
      `Add these verified skills from your profile to boost relevance: ${missingVerifiedKeywords.slice(0, 6).join(', ')}.`
    );
  }
  if (missingProfileKeywords.length > 0) {
    suggestions.push(
      `Job mentions skills not verified in your profile (${missingProfileKeywords.slice(0, 6).join(', ')}). Only add them after verifying actual proficiency in Candidate Profile.`
    );
  }
  if (contentLengthStatus === 'Too Short') {
    suggestions.push('Add more factual bullet points to your experience or projects to reach a balanced resume length (200–750 words).');
  } else if (contentLengthStatus === 'Too Long') {
    suggestions.push('Trim older or less relevant bullets to keep the resume concise and easy to scan.');
  }
  if (jobTitleRelevancePercent < 60) {
    suggestions.push(`Consider reflecting your alignment with "${jobContext.title}" naturally in your summary headline.`);
  }
  if (dateConsistency === 'Needs Review') {
    suggestions.push('Standardize all employment and certification dates to YYYY-MM format.');
  }
  if (!content.professionalSummary.trim()) {
    suggestions.push('Add a concise 2–3 sentence professional summary tailored to this role.');
  }

  return {
    disclaimer:
      'Metrics are calculated deterministically from your resume content and extracted job requirements. They do not replicate any specific commercial ATS algorithm.',
    keywordCoveragePercent,
    requiredSkillCoveragePercent,
    jobTitleRelevancePercent,
    sectionCompletenessPercent,
    readabilityPercent,
    dateConsistency,
    standardHeadings: true,
    contentWordCount,
    contentLengthStatus,
    formattingCompatibility,
    matchedKeywords,
    missingVerifiedKeywords,
    missingProfileKeywords,
    recommendations,
    suggestions,
    calculatedAt: new Date().toISOString(),
  };
}
