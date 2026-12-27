import type {
  ConfidenceLevel,
  JobSkillCategory,
  MatchMethod,
  MatchSkillStatus,
  SkillImportance,
  SkillRequirementType,
} from '@prisma/client';
import {
  areExplicitlyDistinctSkills,
  compareNormalizedSkills,
  normalizeSkill,
} from './skillNormalization';
import { cosineSimilarity, type EmbeddingProvider } from './embeddingMatcher';

export interface VerifiedCandidateInput {
  skills: Array<{
    name: string;
    category: string;
    level: string;
    yearsExperience: number | null;
    isVerified: boolean;
  }>;
  educations: Array<{
    degree: string;
    specialization: string | null;
    isCurrent: boolean;
  }>;
  experiences: Array<{
    jobTitle: string;
    employmentType: string;
    startDate: Date;
    endDate: Date | null;
    isCurrent: boolean;
    technologies: string[];
    responsibilities: string[];
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
  }>;
  certifications: Array<{
    name: string;
    issuingOrganization: string;
  }>;
}

export interface JobAnalysisInput {
  id: string;
  experienceMin: number | null;
  experienceMax: number | null;
  fresherEligible: boolean | null;
  minimumEducation: string | null;
  skills: Array<{
    skillName: string;
    normalizedSkillName: string;
    category: JobSkillCategory;
    requirementType: SkillRequirementType;
    importance: SkillImportance;
    evidence: string | null;
  }>;
  requirements: Array<{
    requirementType: string;
    description: string;
    isMandatory: boolean;
  }>;
}

export interface EvaluatedSkillMatch {
  jobSkillName: string;
  normalizedJobSkill: string;
  category: JobSkillCategory;
  requirementType: SkillRequirementType;
  importance: SkillImportance;
  status: MatchSkillStatus;
  matchMethod: MatchMethod;
  candidateSkillName: string | null;
  normalizationConfidence: number;
  similarityScore: number;
  evidence: string | null;
}

export interface MatchComputationResult {
  overallScore: number;
  mandatorySkillsScore: number;
  preferredSkillsScore: number;
  softSkillsScore: number;
  experienceScore: number;
  educationScore: number;
  projectRelevanceScore: number;
  certificationBonus: number;
  dataCoveragePercent: number;
  confidenceLevel: ConfidenceLevel;
  strengths: string[];
  recommendations: string[];
  explanation: string;
  scoreBreakdown: Record<string, { score: number; weight: number; applicable: boolean; note: string }>;
  usedEmbeddings: boolean;
  skills: EvaluatedSkillMatch[];
}

function importanceWeight(importance: SkillImportance): number {
  if (importance === 'HIGH') return 1.5;
  if (importance === 'LOW') return 0.75;
  return 1;
}

function degreeRank(text: string): number {
  const lower = text.toLowerCase();
  if (/ph\.?d|doctor/.test(lower)) return 4;
  if (/master|m\.?s\b|m\.?tech|mba|m\.?sc/.test(lower)) return 3;
  if (/bachelor|b\.?s\b|b\.?tech|b\.?e\b|b\.?sc|bca|b\.?com/.test(lower)) return 2;
  if (/diploma|associate/.test(lower)) return 1;
  return 0;
}

function computeCandidateYears(experiences: VerifiedCandidateInput['experiences']): number {
  let totalMonths = 0;
  for (const exp of experiences) {
    const start = new Date(exp.startDate);
    const end = exp.isCurrent || !exp.endDate ? new Date() : new Date(exp.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
    const months = Math.max(
      0,
      (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth())
    );
    // Internships count at full duration toward internship/entry experience transparency
    totalMonths += months;
  }
  return Math.round((totalMonths / 12) * 10) / 10;
}

export async function computeJobMatch(
  candidate: VerifiedCandidateInput,
  analysis: JobAnalysisInput,
  embeddingProvider?: EmbeddingProvider
): Promise<MatchComputationResult> {
  // STRICT RULE: Only use verified candidate skills! Unverified AI drafts are excluded.
  const verifiedSkills = candidate.skills.filter((s) => s.isVerified);
  const normalizedCandidateSkills = verifiedSkills.map((s) => ({
    raw: s,
    norm: normalizeSkill(s.name),
  }));

  // Extract normalized technologies from verified projects & experience for partial evidence
  const projectTechNorms = new Set<string>();
  for (const proj of candidate.projects) {
    for (const tech of proj.technologies) {
      projectTechNorms.add(normalizeSkill(tech).normalized);
    }
  }
  for (const exp of candidate.experiences) {
    for (const tech of exp.technologies) {
      projectTechNorms.add(normalizeSkill(tech).normalized);
    }
  }

  let usedEmbeddings = false;
  const evaluatedSkills: EvaluatedSkillMatch[] = [];
  const unmatchedIndices: number[] = [];

  for (const jobSkill of analysis.skills) {
    const jobNorm = normalizeSkill(jobSkill.skillName);

    let bestMatch: {
      status: MatchSkillStatus;
      matchMethod: MatchMethod;
      candidateSkillName: string | null;
      similarityScore: number;
      normalizationConfidence: number;
    } | null = null;

    for (const cand of normalizedCandidateSkills) {
      const comparison = compareNormalizedSkills(jobNorm, cand.norm);
      if (!comparison) continue;
      if (!bestMatch || comparison.similarityScore > bestMatch.similarityScore) {
        bestMatch = {
          ...comparison,
          candidateSkillName: cand.raw.name,
        };
      }
    }

    // Fallback: partial credit when skill appears in verified project/experience tech tags
    if (!bestMatch && projectTechNorms.has(jobNorm.normalized)) {
      bestMatch = {
        status: 'PARTIAL',
        matchMethod: 'PROJECT_EVIDENCE',
        candidateSkillName: null,
        similarityScore: 0.72,
        normalizationConfidence: jobNorm.confidence,
      };
    }

    if (bestMatch) {
      evaluatedSkills.push({
        jobSkillName: jobSkill.skillName,
        normalizedJobSkill: jobNorm.normalized,
        category: jobSkill.category,
        requirementType: jobSkill.requirementType,
        importance: jobSkill.importance,
        status: bestMatch.status,
        matchMethod: bestMatch.matchMethod,
        candidateSkillName: bestMatch.candidateSkillName,
        normalizationConfidence: bestMatch.normalizationConfidence,
        similarityScore: bestMatch.similarityScore,
        evidence: jobSkill.evidence,
      });
    } else {
      unmatchedIndices.push(evaluatedSkills.length);
      evaluatedSkills.push({
        jobSkillName: jobSkill.skillName,
        normalizedJobSkill: jobNorm.normalized,
        category: jobSkill.category,
        requirementType: jobSkill.requirementType,
        importance: jobSkill.importance,
        status: 'MISSING',
        matchMethod: 'UNMATCHED',
        candidateSkillName: null,
        normalizationConfidence: jobNorm.confidence,
        similarityScore: 0,
        evidence: jobSkill.evidence,
      });
    }
  }

  // Optional Gemini embedding semantic similarity pass for still-unmatched skills
  if (embeddingProvider && unmatchedIndices.length > 0 && normalizedCandidateSkills.length > 0) {
    const jobTexts = unmatchedIndices.map((idx) => evaluatedSkills[idx].jobSkillName);
    const candTexts = normalizedCandidateSkills.map((c) => c.raw.name);
    const vectors = await embeddingProvider.embedTexts([...jobTexts, ...candTexts]);
    if (vectors.length === jobTexts.length + candTexts.length && vectors[0].length > 0) {
      usedEmbeddings = true;
      const jobVecs = vectors.slice(0, jobTexts.length);
      const candVecs = vectors.slice(jobTexts.length);

      for (let i = 0; i < unmatchedIndices.length; i++) {
        const evalIdx = unmatchedIndices[i];
        const target = evaluatedSkills[evalIdx];
        let bestSim = 0;
        let bestCandName: string | null = null;

        for (let j = 0; j < normalizedCandidateSkills.length; j++) {
          const candNorm = normalizedCandidateSkills[j].norm;
          if (areExplicitlyDistinctSkills(target.normalizedJobSkill, candNorm.normalized)) {
            continue;
          }
          const sim = cosineSimilarity(jobVecs[i], candVecs[j]);
          if (sim > bestSim) {
            bestSim = sim;
            bestCandName = normalizedCandidateSkills[j].raw.name;
          }
        }

        if (bestSim >= 0.86 && bestCandName) {
          target.status = 'PARTIAL';
          target.matchMethod = 'EMBEDDING_SEMANTIC';
          target.candidateSkillName = bestCandName;
          target.similarityScore = Math.round(bestSim * 100) / 100;
          target.normalizationConfidence = 0.7;
        }
      }
    }
  }

  const scoreGroup = (items: EvaluatedSkillMatch[]): number | null => {
    if (items.length === 0) return null;
    let earned = 0;
    let total = 0;
    for (const item of items) {
      const w = importanceWeight(item.importance);
      total += w;
      if (item.status === 'MATCHED') earned += w;
      else if (item.status === 'PARTIAL') earned += w * Math.max(0.5, item.similarityScore * 0.75);
    }
    return total > 0 ? Math.round((earned / total) * 100) : null;
  };

  const mandatoryTech = evaluatedSkills.filter(
    (s) => s.category !== 'SOFT_SKILL' && s.requirementType === 'MANDATORY'
  );
  const preferredTech = evaluatedSkills.filter(
    (s) => s.category !== 'SOFT_SKILL' && s.requirementType === 'PREFERRED'
  );
  const softSkills = evaluatedSkills.filter((s) => s.category === 'SOFT_SKILL');

  const mandatoryScore = scoreGroup(mandatoryTech);
  const preferredScore = scoreGroup(preferredTech);
  const softScore = scoreGroup(softSkills);

  // Experience compatibility
  const candidateYears = computeCandidateYears(candidate.experiences);
  let experienceScore: number | null = null;
  let experienceNote = 'No explicit experience range stated in job analysis.';
  if (analysis.experienceMin !== null || analysis.experienceMax !== null) {
    const reqMin = analysis.experienceMin ?? 0;
    if (reqMin === 0 || (analysis.fresherEligible === true && candidateYears === 0)) {
      experienceScore = 100;
      experienceNote = `Eligible for entry/fresher role (${candidateYears} yrs verified experience).`;
    } else if (candidateYears >= reqMin) {
      experienceScore = 100;
      experienceNote = `${candidateYears} yrs verified experience meets ${reqMin}+ yr requirement.`;
    } else if (candidateYears > 0) {
      experienceScore = Math.max(20, Math.round((candidateYears / reqMin) * 100));
      experienceNote = `${candidateYears} yrs verified experience vs ${reqMin} yrs required.`;
    } else {
      experienceScore = 0;
      experienceNote = `0 yrs verified experience logged vs ${reqMin} yrs required.`;
    }
  }

  // Education compatibility
  let educationScore: number | null = null;
  let educationNote = 'No explicit education requirement stated.';
  if (analysis.minimumEducation) {
    const reqRank = degreeRank(analysis.minimumEducation);
    const candMaxRank = candidate.educations.reduce(
      (max, e) => Math.max(max, degreeRank(`${e.degree} ${e.specialization ?? ''}`)),
      0
    );
    if (candidate.educations.length === 0) {
      educationScore = 0;
      educationNote = `No education records added vs required "${analysis.minimumEducation}".`;
    } else if (reqRank === 0 || candMaxRank >= reqRank) {
      educationScore = 100;
      educationNote = `Meets or exceeds "${analysis.minimumEducation}".`;
    } else {
      educationScore = Math.round((candMaxRank / reqRank) * 100);
      educationNote = `Candidate degree level is below "${analysis.minimumEducation}".`;
    }
  }

  // Project relevance against all technical job skills
  const techJobSkills = evaluatedSkills.filter((s) => s.category !== 'SOFT_SKILL');
  let projectRelevanceScore: number | null = null;
  let projectNote = 'Add verified projects to improve relevance scoring.';
  if (candidate.projects.length > 0 && techJobSkills.length > 0) {
    const targetNorms = new Set(techJobSkills.map((s) => s.normalizedJobSkill));
    const coveredByProjects = new Set<string>();
    for (const proj of candidate.projects) {
      for (const tech of proj.technologies) {
        const n = normalizeSkill(tech).normalized;
        if (targetNorms.has(n)) coveredByProjects.add(n);
      }
    }
    projectRelevanceScore = Math.min(
      100,
      Math.round((coveredByProjects.size / Math.max(1, targetNorms.size)) * 100)
    );
    projectNote = `${coveredByProjects.size} of ${targetNorms.size} technical job skills demonstrated in verified projects.`;
  } else if (candidate.projects.length > 0) {
    projectRelevanceScore = 50;
    projectNote = `${candidate.projects.length} verified project(s) logged.`;
  }

  // Certifications bonus (up to +5 points)
  const certReqs = analysis.requirements.filter((r) => r.requirementType === 'CERTIFICATION');
  let certificationBonus = 0;
  if (candidate.certifications.length > 0 && certReqs.length > 0) {
    const certMatched = certReqs.some((cr) =>
      candidate.certifications.some((cc) =>
        cr.description.toLowerCase().includes(cc.name.toLowerCase()) ||
        cc.name.toLowerCase().includes(cr.description.toLowerCase())
      )
    );
    certificationBonus = certMatched ? 5 : 2;
  } else if (candidate.certifications.length > 0) {
    certificationBonus = 2;
  }

  // Dynamic weighted combination (redistributes weight when a job omits a section)
  const components: Array<{ key: string; weight: number; score: number | null; note: string }> = [
    {
      key: 'mandatoryTechnical',
      weight: 35,
      score: mandatoryScore,
      note:
        mandatoryScore === null
          ? 'No mandatory technical skills specified.'
          : `${mandatoryTech.filter((s) => s.status === 'MATCHED').length}/${mandatoryTech.length} matched`,
    },
    {
      key: 'preferredTechnical',
      weight: 15,
      score: preferredScore,
      note:
        preferredScore === null
          ? 'No preferred technical skills specified.'
          : `${preferredTech.filter((s) => s.status === 'MATCHED').length}/${preferredTech.length} matched`,
    },
    {
      key: 'softSkills',
      weight: 10,
      score: softScore,
      note:
        softScore === null
          ? 'No soft skills specified.'
          : `${softSkills.filter((s) => s.status === 'MATCHED').length}/${softSkills.length} matched`,
    },
    { key: 'experience', weight: 20, score: experienceScore, note: experienceNote },
    { key: 'education', weight: 10, score: educationScore, note: educationNote },
    { key: 'projectRelevance', weight: 10, score: projectRelevanceScore, note: projectNote },
  ];

  let activeWeightSum = 0;
  let weightedTotal = 0;
  const scoreBreakdown: MatchComputationResult['scoreBreakdown'] = {};

  for (const c of components) {
    const applicable = c.score !== null;
    if (applicable) {
      activeWeightSum += c.weight;
      weightedTotal += c.score! * c.weight;
    }
    scoreBreakdown[c.key] = {
      score: c.score ?? 0,
      weight: c.weight,
      applicable,
      note: c.note,
    };
  }

  const baseScore = activeWeightSum > 0 ? weightedTotal / activeWeightSum : 0;
  const overallScore = Math.min(100, Math.round((baseScore + certificationBonus) * 10) / 10);

  // Data coverage & confidence indicator
  const coverageChecks = [
    verifiedSkills.length > 0,
    candidate.experiences.length > 0,
    candidate.educations.length > 0,
    candidate.projects.length > 0,
    analysis.skills.length > 0,
    analysis.experienceMin !== null || analysis.experienceMax !== null || analysis.fresherEligible !== null,
  ];
  const dataCoveragePercent = Math.round(
    (coverageChecks.filter(Boolean).length / coverageChecks.length) * 100
  );
  const confidenceLevel: ConfidenceLevel =
    dataCoveragePercent >= 75 ? 'HIGH' : dataCoveragePercent >= 45 ? 'MEDIUM' : 'LOW';

  // Generate transparent strengths, recommendations, and plain-English explanation
  const matched = evaluatedSkills.filter((s) => s.status === 'MATCHED');
  const partial = evaluatedSkills.filter((s) => s.status === 'PARTIAL');
  const missingMandatory = evaluatedSkills.filter(
    (s) => s.status === 'MISSING' && s.requirementType === 'MANDATORY'
  );
  const missingPreferred = evaluatedSkills.filter(
    (s) => s.status === 'MISSING' && s.requirementType === 'PREFERRED'
  );

  const strengths: string[] = [];
  if (matched.length > 0) {
    strengths.push(
      `Direct verified match on ${matched.slice(0, 5).map((m) => m.jobSkillName).join(', ')}.`
    );
  }
  if (experienceScore !== null && experienceScore >= 85) {
    strengths.push(`Strong experience alignment (${candidateYears} yrs verified).`);
  }
  if (educationScore === 100 && analysis.minimumEducation) {
    strengths.push(`Meets the stated education requirement (${analysis.minimumEducation}).`);
  }
  if (projectRelevanceScore !== null && projectRelevanceScore >= 50) {
    strengths.push('Verified projects demonstrate relevant job technologies.');
  }

  const recommendations: string[] = [];
  if (missingMandatory.length > 0) {
    recommendations.push(
      `Verify or build proficiency in missing mandatory skills: ${missingMandatory
        .slice(0, 5)
        .map((m) => m.jobSkillName)
        .join(', ')}.`
    );
  }
  if (partial.length > 0) {
    recommendations.push(
      `Highlight direct experience with partially matched skills: ${partial
        .slice(0, 4)
        .map((p) => p.jobSkillName)
        .join(', ')}.`
    );
  }
  if (missingPreferred.length > 0) {
    recommendations.push(
      `Consider adding preferred skills if you have verified experience: ${missingPreferred
        .slice(0, 4)
        .map((m) => m.jobSkillName)
        .join(', ')}.`
    );
  }
  if (verifiedSkills.length === 0) {
    recommendations.push(
      'Add and verify skills in your Candidate Profile — unverified AI drafts are excluded from matching.'
    );
  }

  const explanation = `Overall score of ${overallScore}% calculated from verified candidate data across ${
    components.filter((c) => c.score !== null).length
  } applicable dimensions (${matched.length} matched, ${partial.length} partial, ${
    missingMandatory.length + missingPreferred.length
  } missing skills${certificationBonus > 0 ? `, +${certificationBonus}% certification bonus` : ''}). Confidence: ${confidenceLevel} (${dataCoveragePercent}% data coverage).`;

  return {
    overallScore,
    mandatorySkillsScore: mandatoryScore ?? 0,
    preferredSkillsScore: preferredScore ?? 0,
    softSkillsScore: softScore ?? 0,
    experienceScore: experienceScore ?? 0,
    educationScore: educationScore ?? 0,
    projectRelevanceScore: projectRelevanceScore ?? 0,
    certificationBonus,
    dataCoveragePercent,
    confidenceLevel,
    strengths,
    recommendations,
    explanation,
    scoreBreakdown,
    usedEmbeddings,
    skills: evaluatedSkills,
  };
}
