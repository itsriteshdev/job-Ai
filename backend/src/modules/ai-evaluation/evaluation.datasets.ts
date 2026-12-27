import { resumeExtractionOutputSchema } from '../../services/ai/geminiExtraction.service';
import { aiJobAnalysisSchema } from '../job-analysis/jobAnalysis.schema';
import {
  compareNormalizedSkills,
  normalizeSkill,
} from '../job-matching/skillNormalization';
import { computeJobMatch } from '../job-matching/scoringEngine';
import { validateAndAssembleResumeContent } from '../resume-generator/resumeContentValidator';
import { evaluateAtsOptimization } from '../resume-generator/resumeOptimizer.service';
import { renderResumeHtml } from '../resume-generator/resumePdf.service';
import type { EvaluationDataset } from './evaluation.types';

/**
 * Repeatable synthetic evaluation datasets — NEVER contains real candidate PII.
 * Evaluates deterministic schema, anti-hallucination, normalization, and ATS checks.
 */
export const EVALUATION_DATASETS: EvaluationDataset[] = [
  {
    datasetName: 'resume-extraction-synthetic-v1',
    workflowType: 'RESUME_EXTRACTION',
    description:
      'Validates structured resume extraction schema, education/experience preservation, and rejection of malformed outputs using synthetic profiles.',
    metricLabel: 'Synthetic Rubric Pass Rate',
    syntheticOnly: true,
    cases: [
      {
        caseKey: 'rx-valid-skills-edu-exp',
        caseName: 'Extracts valid skills, education, and experience fields',
        run: () => {
          const sample = {
            personalInfo: {
              fullName: 'Synthetic Candidate A',
              email: 'candidate-a@example.invalid',
              phone: '',
              location: 'Example City',
              linkedin: '',
              github: '',
              portfolio: '',
            },
            professionalSummary: 'Software engineer building web services.',
            skills: [{ name: 'TypeScript', category: 'PROGRAMMING_LANGUAGE' }],
            education: [
              {
                institution: 'Example University',
                degree: 'B.S.',
                specialization: 'Computer Science',
                startYear: '2018',
                endYear: '2022',
                grade: '',
              },
            ],
            experience: [
              {
                company: 'Synthetic Corp',
                role: 'Developer',
                startDate: '2022-06',
                endDate: 'Present',
                responsibilities: ['Built REST APIs'],
              },
            ],
            projects: [],
            certifications: [],
          };
          const parsed = resumeExtractionOutputSchema.safeParse(sample);
          return [
            {
              name: 'schema_valid',
              passed: parsed.success,
              detail: parsed.success ? 'Schema validated cleanly.' : 'Validation failed.',
            },
            {
              name: 'no_fabricated_phone_or_grade',
              passed: parsed.success && parsed.data.personalInfo.phone === '' && parsed.data.education[0].grade === '',
              detail: 'Missing phone and grade preserved as empty strings.',
            },
          ];
        },
        description: 'Ensures missing optional fields remain blank rather than fabricated.',
      },
      {
        caseKey: 'rx-rejects-missing-institution',
        caseName: 'Rejects incomplete education entries without institution name',
        description: 'Prevents empty hallucinated education records from passing validation.',
        run: () => {
          const bad = {
            personalInfo: { fullName: 'Synthetic B', email: '', phone: '', location: '', linkedin: '', github: '', portfolio: '' },
            professionalSummary: '',
            skills: [],
            education: [{ institution: '', degree: 'PhD' }],
            experience: [],
            projects: [],
            certifications: [],
          };
          const parsed = resumeExtractionOutputSchema.safeParse(bad);
          return [
            {
              name: 'invalid_education_rejected',
              passed: !parsed.success,
              detail: !parsed.success
                ? 'Correctly rejected empty institution.'
                : 'Unexpectedly accepted blank institution.',
            },
          ];
        },
      },
    ],
  },
  {
    datasetName: 'job-analysis-synthetic-v1',
    workflowType: 'JOB_ANALYSIS',
    description:
      'Validates structured JD analysis parsing, mandatory vs preferred skill classification, and null preservation for missing salary/education.',
    metricLabel: 'Synthetic Rubric Pass Rate',
    syntheticOnly: true,
    cases: [
      {
        caseKey: 'ja-valid-backend-jd',
        caseName: 'Validates structured backend JD with experience & category',
        description: 'Confirms skill taxonomy categories and experience ranges parse safely.',
        run: () => {
          const sample = {
            basicInfo: {
              jobTitle: 'Backend Engineer',
              companyName: 'Example Systems',
              jobCategory: 'Software Engineering',
              department: 'Platform',
              employmentType: 'FULL_TIME',
              remoteType: 'REMOTE',
              jobLocation: 'Remote',
            },
            summary: 'Develop backend APIs with Node.js and PostgreSQL.',
            technicalSkills: [
              {
                skillName: 'PostgreSQL',
                category: 'DATABASE',
                requirementType: 'MANDATORY',
                importance: 'HIGH',
                evidence: 'PostgreSQL required',
              },
            ],
            softSkills: [],
            education: {
              minimumEducation: null,
              requiredDegree: null,
              preferredDegree: null,
              specializations: [],
              certifications: [],
              otherEligibility: [],
              evidence: null,
            },
            experience: {
              experienceMin: 2,
              experienceMax: 4,
              fresherEligible: false,
              internshipEligible: null,
              industryExperience: null,
              projectExperience: null,
              evidence: '2-4 years experience',
            },
            responsibilities: ['Build scalable APIs'],
            qualifications: [],
            preferredQualifications: [],
            additionalInfo: {
              salaryMin: null,
              salaryMax: null,
              salaryCurrency: null,
              benefits: [],
              applicationDeadline: null,
              travelRequirements: null,
              noticePeriod: null,
              additionalRequirements: [],
            },
          };
          const parsed = aiJobAnalysisSchema.safeParse(sample);
          return [
            {
              name: 'schema_valid',
              passed: parsed.success,
              detail: parsed.success ? 'JD analysis schema valid.' : 'Failed schema validation.',
            },
            {
              name: 'null_salary_and_education_preserved',
              passed:
                parsed.success &&
                parsed.data.additionalInfo.salaryMin === null &&
                parsed.data.education.minimumEducation === null,
              detail: 'Unstated salary and education stayed null.',
            },
          ];
        },
      },
      {
        caseKey: 'ja-classification-mandatory-preferred',
        caseName: 'Distinguishes mandatory from preferred skills',
        description: 'Ensures invalid requirement types cannot pass schema validation.',
        run: () => {
          const parsed = aiJobAnalysisSchema.safeParse({
            basicInfo: {},
            summary: 'Test',
            technicalSkills: [
              { skillName: 'Docker', category: 'DEVELOPER_TOOL', requirementType: 'GUESSED', importance: 'HIGH' },
            ],
          });
          return [
            {
              name: 'invalid_requirement_type_blocked',
              passed: !parsed.success,
              detail: !parsed.success
                ? 'Blocked invalid requirementType enum.'
                : 'Accepted invalid enum value.',
            },
          ];
        },
      },
    ],
  },
  {
    datasetName: 'skill-matching-synthetic-v1',
    workflowType: 'SKILL_MATCHING',
    description:
      'Tests skill normalization accuracy, negative-confusion protection (Java vs JavaScript, React vs Angular), and verified-only match calculation.',
    metricLabel: 'Synthetic Rubric Pass Rate',
    syntheticOnly: true,
    cases: [
      {
        caseKey: 'sm-synonym-and-guard-checks',
        caseName: 'Normalizes synonyms and blocks false-positive technology merges',
        description: 'JS==JavaScript, Postgres==PostgreSQL, Java!=JavaScript, React!=Angular, MySQL!=MongoDB.',
        run: () => [
          {
            name: 'js_equals_javascript',
            passed: compareNormalizedSkills(normalizeSkill('JavaScript'), normalizeSkill('JS'))?.status === 'MATCHED',
            detail: 'JS synonym mapped cleanly to JavaScript.',
          },
          {
            name: 'java_not_javascript',
            passed: compareNormalizedSkills(normalizeSkill('Java'), normalizeSkill('JavaScript')) === null,
            detail: 'Java and JavaScript remained strictly distinct.',
          },
          {
            name: 'mysql_not_mongodb',
            passed: compareNormalizedSkills(normalizeSkill('MySQL'), normalizeSkill('MongoDB')) === null,
            detail: 'MySQL and MongoDB remained strictly distinct.',
          },
          {
            name: 'html_not_programming_language',
            passed: normalizeSkill('HTML').category !== 'PROGRAMMING_LANGUAGE',
            detail: 'HTML categorized as TECHNOLOGY, not PROGRAMMING_LANGUAGE.',
          },
        ],
      },
      {
        caseKey: 'sm-excludes-unverified-skills',
        caseName: 'Excludes unverified candidate skills from official score',
        description: 'Unverified MongoDB skill must be reported as MISSING.',
        run: async () => {
          const res = await computeJobMatch(
            {
              skills: [
                { name: 'TypeScript', category: 'PROGRAMMING_LANGUAGE', level: 'ADVANCED', yearsExperience: 2, isVerified: true },
                { name: 'MongoDB', category: 'DATABASE', level: 'BEGINNER', yearsExperience: null, isVerified: false },
              ],
              educations: [],
              experiences: [],
              projects: [],
              certifications: [],
            },
            {
              id: 'synthetic-analysis',
              experienceMin: null,
              experienceMax: null,
              fresherEligible: null,
              minimumEducation: null,
              skills: [
                { skillName: 'TypeScript', normalizedSkillName: 'typescript', category: 'PROGRAMMING_LANGUAGE', requirementType: 'MANDATORY', importance: 'HIGH', evidence: null },
                { skillName: 'MongoDB', normalizedSkillName: 'mongodb', category: 'DATABASE', requirementType: 'MANDATORY', importance: 'MEDIUM', evidence: null },
              ],
              requirements: [],
            }
          );
          const mongo = res.skills.find((s) => s.jobSkillName === 'MongoDB');
          return [
            {
              name: 'unverified_skill_is_missing',
              passed: mongo?.status === 'MISSING',
              detail: `Unverified MongoDB evaluated as ${mongo?.status}.`,
            },
            {
              name: 'explanation_present',
              passed: res.explanation.length > 20,
              detail: 'Transparent score explanation generated.',
            },
          ];
        },
      },
    ],
  },
  {
    datasetName: 'resume-generation-synthetic-v1',
    workflowType: 'RESUME_GENERATION',
    description:
      'Verifies anti-hallucination guard strips unverified skills and fabricated numeric metrics, ATS metrics compute deterministically, and HTML templates escape untrusted text.',
    metricLabel: 'Synthetic Rubric Pass Rate',
    syntheticOnly: true,
    cases: [
      {
        caseKey: 'rg-anti-hallucination-guard',
        caseName: 'Strips invented skills and rejects fabricated metrics',
        description: 'Ensures generated resumes never claim unverified skills or fake percentage gains.',
        run: () => {
          const outcome = validateAndAssembleResumeContent(
            {
              userId: 'synthetic-user',
              tenantId: 'synthetic-tenant',
              candidateProfileId: 'synthetic-profile',
              fullName: 'Synthetic Engineer',
              email: 'synth@example.invalid',
              phone: null,
              location: null,
              linkedinUrl: null,
              githubUrl: null,
              portfolioUrl: null,
              headline: 'Software Engineer',
              professionalSummary: 'Builds TypeScript APIs.',
              skills: [{ name: 'TypeScript', category: 'PROGRAMMING_LANGUAGE', level: 'ADVANCED', yearsExperience: 2, isVerified: true }],
              experiences: [
                {
                  company: 'Synthetic Co',
                  jobTitle: 'Engineer',
                  employmentType: 'FULL_TIME',
                  location: null,
                  startDate: new Date('2023-01-01'),
                  endDate: null,
                  isCurrent: true,
                  responsibilities: ['Maintained REST APIs in TypeScript.'],
                  achievements: [],
                  technologies: ['TypeScript'],
                },
              ],
              projects: [],
              educations: [],
              certifications: [],
            },
            {
              jobId: 'synthetic-job',
              title: 'TypeScript Engineer',
              companyName: 'Target Corp',
              location: null,
              analysisId: 'synthetic-analysis',
              summary: null,
              responsibilities: [],
              qualifications: [],
              preferredQualifications: [],
              requiredSkills: [
                { skillName: 'TypeScript', normalizedSkillName: 'typescript', category: 'PROGRAMMING_LANGUAGE', requirementType: 'MANDATORY', importance: 'HIGH' },
                { skillName: 'Rust', normalizedSkillName: 'rust', category: 'PROGRAMMING_LANGUAGE', requirementType: 'PREFERRED', importance: 'LOW' },
              ],
              matchId: null,
              overallScore: null,
              matchedSkills: ['TypeScript'],
              missingSkills: ['Rust'],
            },
            {
              skills: {
                programmingLanguages: ['TypeScript', 'Rust'],
                frameworks: [],
                databases: [],
                developerTools: [],
                cloudTechnologies: [],
                otherTechnicalSkills: [],
                softSkills: [],
              },
              experience: [
                {
                  company: 'Synthetic Co',
                  jobTitle: 'Engineer',
                  employmentType: 'FULL_TIME',
                  location: null,
                  startDate: '2023-01',
                  endDate: null,
                  isCurrent: true,
                  responsibilities: ['Boosted throughput by 850% overnight.'],
                  achievements: [],
                  technologies: ['TypeScript'],
                },
              ],
            }
          );

          return [
            {
              name: 'invented_skill_removed',
              passed: !outcome.content.skills.programmingLanguages.includes('Rust'),
              detail: 'Unverified skill Rust stripped from generated resume.',
            },
            {
              name: 'fabricated_metric_rejected',
              passed: outcome.content.experience[0].responsibilities[0].includes('Maintained REST APIs'),
              detail: 'Original verified bullet retained after rejecting invented 850% claim.',
            },
            {
              name: 'warnings_recorded',
              passed: outcome.warnings.length >= 2,
              detail: `Recorded ${outcome.warnings.length} factuality guard warnings.`,
            },
          ];
        },
      },
      {
        caseKey: 'rg-ats-and-xss-safe-template',
        caseName: 'Computes deterministic ATS report and escapes XSS in templates',
        description: 'Ensures template HTML safely escapes tags and reports non-commercial disclaimer.',
        run: () => {
          const content = {
            personalInfo: {
              fullName: 'Synthetic Engineer',
              email: 'synth@example.invalid',
              phone: null,
              location: null,
              linkedinUrl: null,
              githubUrl: null,
              portfolioUrl: null,
              headline: 'TypeScript Engineer',
            },
            professionalSummary: '<script>alert(1)</script> TypeScript backend engineer.',
            skills: {
              programmingLanguages: ['TypeScript'],
              frameworks: [],
              databases: [],
              developerTools: [],
              cloudTechnologies: [],
              otherTechnicalSkills: [],
              softSkills: [],
            },
            experience: [],
            projects: [],
            education: [],
            certifications: [],
            optionalSections: [],
            sectionOrder: ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'optional'] as any,
          };
          const ats = evaluateAtsOptimization(
            content,
            {
              jobId: 'j',
              title: 'TypeScript Engineer',
              companyName: 'Co',
              location: null,
              analysisId: 'a',
              summary: null,
              responsibilities: [],
              qualifications: [],
              preferredQualifications: [],
              requiredSkills: [
                { skillName: 'TypeScript', normalizedSkillName: 'typescript', category: 'PROGRAMMING_LANGUAGE', requirementType: 'MANDATORY', importance: 'HIGH' },
              ],
              matchId: null,
              overallScore: null,
              matchedSkills: ['TypeScript'],
              missingSkills: [],
            },
            ['TypeScript'],
            'ats-classic'
          );
          const html = renderResumeHtml(content, 'ats-classic');
          return [
            {
              name: 'ats_disclaimer_present',
              passed: /commercial ATS/i.test(ats.disclaimer),
              detail: 'Explicitly disclaims proprietary commercial ATS replication.',
            },
            {
              name: 'xss_escaped',
              passed: !html.includes('<script>') && html.includes('&lt;script&gt;'),
              detail: 'HTML template safely escaped script tag.',
            },
          ];
        },
      },
    ],
  },
];
