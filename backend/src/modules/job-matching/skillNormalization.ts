import type { JobSkillCategory, MatchMethod, MatchSkillStatus } from '@prisma/client';

export interface TaxonomyEntry {
  canonicalName: string;
  displayName: string;
  category: JobSkillCategory;
  synonyms: string[];
  relatedSkills: string[];
  neverConfuseWith: string[];
}

/**
 * Curated canonical skill taxonomy with strict negative-confusion guards.
 * Ensures equivalent names match cleanly (JS == JavaScript, PostgreSQL == Postgres)
 * while distinct technologies never falsely merge (Java != JavaScript, React != Angular, MySQL != MongoDB).
 */
export const SKILL_TAXONOMY: TaxonomyEntry[] = [
  // Programming Languages
  {
    canonicalName: 'javascript',
    displayName: 'JavaScript',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['js', 'ecmascript', 'es6', 'es2015', 'vanilla js', 'vanilla javascript'],
    relatedSkills: ['typescript'],
    neverConfuseWith: ['java'],
  },
  {
    canonicalName: 'typescript',
    displayName: 'TypeScript',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['ts'],
    relatedSkills: ['javascript'],
    neverConfuseWith: ['java'],
  },
  {
    canonicalName: 'java',
    displayName: 'Java',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['core java', 'java se', 'java ee', 'jdk'],
    relatedSkills: ['kotlin'],
    neverConfuseWith: ['javascript', 'typescript'],
  },
  {
    canonicalName: 'python',
    displayName: 'Python',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['py', 'python3', 'python 3'],
    relatedSkills: [],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'sql',
    displayName: 'SQL',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['structured query language', 't-sql', 'pl/sql', 'ansi sql'],
    relatedSkills: ['postgresql', 'mysql', 'sqlite'],
    neverConfuseWith: ['mongodb', 'nosql'],
  },
  {
    canonicalName: 'c++',
    displayName: 'C++',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['cpp'],
    relatedSkills: ['c'],
    neverConfuseWith: ['c#'],
  },
  {
    canonicalName: 'c#',
    displayName: 'C#',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['csharp', 'c sharp'],
    relatedSkills: ['dotnet'],
    neverConfuseWith: ['c++'],
  },
  {
    canonicalName: 'go',
    displayName: 'Go',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['golang'],
    relatedSkills: [],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'rust',
    displayName: 'Rust',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: ['rustlang'],
    relatedSkills: [],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'kotlin',
    displayName: 'Kotlin',
    category: 'PROGRAMMING_LANGUAGE',
    synonyms: [],
    relatedSkills: ['java'],
    neverConfuseWith: [],
  },

  // Markup / Styling / Core Web (NOT programming languages)
  {
    canonicalName: 'html',
    displayName: 'HTML',
    category: 'TECHNOLOGY',
    synonyms: ['html5', 'hypertext markup language'],
    relatedSkills: ['css'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'css',
    displayName: 'CSS',
    category: 'TECHNOLOGY',
    synonyms: ['css3', 'cascading style sheets'],
    relatedSkills: ['tailwind css', 'sass'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'tailwind css',
    displayName: 'Tailwind CSS',
    category: 'FRAMEWORK',
    synonyms: ['tailwind', 'tailwindcss'],
    relatedSkills: ['css'],
    neverConfuseWith: ['bootstrap'],
  },

  // Frameworks & Libraries
  {
    canonicalName: 'react',
    displayName: 'React',
    category: 'FRAMEWORK',
    synonyms: ['react.js', 'reactjs', 'react js'],
    relatedSkills: ['next.js'],
    neverConfuseWith: ['angular', 'vue'],
  },
  {
    canonicalName: 'next.js',
    displayName: 'Next.js',
    category: 'FRAMEWORK',
    synonyms: ['nextjs', 'next js'],
    relatedSkills: ['react'],
    neverConfuseWith: ['nuxt', 'angular'],
  },
  {
    canonicalName: 'angular',
    displayName: 'Angular',
    category: 'FRAMEWORK',
    synonyms: ['angularjs', 'angular.js'],
    relatedSkills: [],
    neverConfuseWith: ['react', 'vue'],
  },
  {
    canonicalName: 'vue',
    displayName: 'Vue.js',
    category: 'FRAMEWORK',
    synonyms: ['vue.js', 'vuejs', 'vue js'],
    relatedSkills: [],
    neverConfuseWith: ['react', 'angular'],
  },
  {
    canonicalName: 'nodejs',
    displayName: 'Node.js',
    category: 'FRAMEWORK',
    synonyms: ['node', 'node.js', 'node js'],
    relatedSkills: ['express'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'express',
    displayName: 'Express.js',
    category: 'FRAMEWORK',
    synonyms: ['express.js', 'expressjs', 'express js'],
    relatedSkills: ['nodejs'],
    neverConfuseWith: ['nestjs', 'fastify'],
  },
  {
    canonicalName: 'spring boot',
    displayName: 'Spring Boot',
    category: 'FRAMEWORK',
    synonyms: ['springboot'],
    // Explicitly related (PARTIAL), NOT identical to general Spring Framework!
    relatedSkills: ['spring framework'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'spring framework',
    displayName: 'Spring Framework',
    category: 'FRAMEWORK',
    synonyms: ['spring'],
    relatedSkills: ['spring boot'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'django',
    displayName: 'Django',
    category: 'FRAMEWORK',
    synonyms: ['django rest framework', 'drf'],
    relatedSkills: [],
    neverConfuseWith: ['flask', 'fastapi'],
  },
  {
    canonicalName: 'fastapi',
    displayName: 'FastAPI',
    category: 'FRAMEWORK',
    synonyms: ['fast api'],
    relatedSkills: [],
    neverConfuseWith: ['django', 'flask'],
  },
  {
    canonicalName: 'flask',
    displayName: 'Flask',
    category: 'FRAMEWORK',
    synonyms: [],
    relatedSkills: [],
    neverConfuseWith: ['django', 'fastapi'],
  },

  // Databases & ORMs
  {
    canonicalName: 'postgresql',
    displayName: 'PostgreSQL',
    category: 'DATABASE',
    synonyms: ['postgres', 'psql', 'pg'],
    relatedSkills: ['sql', 'prisma'],
    neverConfuseWith: ['mongodb', 'mysql'],
  },
  {
    canonicalName: 'mysql',
    displayName: 'MySQL',
    category: 'DATABASE',
    synonyms: ['my sql'],
    relatedSkills: ['sql'],
    neverConfuseWith: ['mongodb', 'postgresql'],
  },
  {
    canonicalName: 'mongodb',
    displayName: 'MongoDB',
    category: 'DATABASE',
    synonyms: ['mongo', 'mongo db'],
    relatedSkills: ['nosql'],
    neverConfuseWith: ['mysql', 'postgresql', 'sql'],
  },
  {
    canonicalName: 'redis',
    displayName: 'Redis',
    category: 'DATABASE',
    synonyms: ['redis cache'],
    relatedSkills: ['bullmq'],
    neverConfuseWith: ['mongodb', 'postgresql'],
  },
  {
    canonicalName: 'prisma',
    displayName: 'Prisma ORM',
    category: 'LIBRARY',
    synonyms: ['prisma orm', 'prisma client'],
    relatedSkills: ['postgresql', 'sql'],
    neverConfuseWith: ['typeorm', 'sequelize'],
  },

  // Cloud & DevOps
  {
    canonicalName: 'aws',
    displayName: 'AWS',
    category: 'CLOUD',
    synonyms: ['amazon web services', 'aws cloud'],
    relatedSkills: ['docker', 'kubernetes'],
    neverConfuseWith: ['azure', 'gcp'],
  },
  {
    canonicalName: 'azure',
    displayName: 'Microsoft Azure',
    category: 'CLOUD',
    synonyms: ['microsoft azure', 'azure cloud'],
    relatedSkills: ['docker'],
    neverConfuseWith: ['aws', 'gcp'],
  },
  {
    canonicalName: 'gcp',
    displayName: 'Google Cloud Platform',
    category: 'CLOUD',
    synonyms: ['google cloud', 'google cloud platform'],
    relatedSkills: ['docker', 'kubernetes'],
    neverConfuseWith: ['aws', 'azure'],
  },
  {
    canonicalName: 'docker',
    displayName: 'Docker',
    category: 'DEVELOPER_TOOL',
    synonyms: ['containers', 'containerization'],
    relatedSkills: ['kubernetes'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'kubernetes',
    displayName: 'Kubernetes',
    category: 'CLOUD',
    synonyms: ['k8s'],
    relatedSkills: ['docker'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'git',
    displayName: 'Git',
    category: 'DEVELOPER_TOOL',
    synonyms: ['version control', 'github', 'gitlab'],
    relatedSkills: [],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'rest api',
    displayName: 'REST API',
    category: 'TECHNOLOGY',
    synonyms: ['rest', 'restful', 'restful apis', 'rest apis'],
    relatedSkills: ['graphql'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'graphql',
    displayName: 'GraphQL',
    category: 'TECHNOLOGY',
    synonyms: ['graph ql'],
    relatedSkills: ['rest api'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'vitest',
    displayName: 'Vitest',
    category: 'TESTING_TOOL',
    synonyms: [],
    relatedSkills: ['jest'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'jest',
    displayName: 'Jest',
    category: 'TESTING_TOOL',
    synonyms: [],
    relatedSkills: ['vitest'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'bullmq',
    displayName: 'BullMQ',
    category: 'LIBRARY',
    synonyms: ['bull mq'],
    relatedSkills: ['redis'],
    neverConfuseWith: [],
  },

  // Soft Skills
  {
    canonicalName: 'communication',
    displayName: 'Communication',
    category: 'SOFT_SKILL',
    synonyms: ['written communication', 'verbal communication', 'effective communication'],
    relatedSkills: ['collaboration'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'teamwork',
    displayName: 'Teamwork',
    category: 'SOFT_SKILL',
    synonyms: ['team collaboration', 'cross-functional collaboration', 'collaboration'],
    relatedSkills: ['communication'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'leadership',
    displayName: 'Leadership',
    category: 'SOFT_SKILL',
    synonyms: ['team leadership', 'mentoring', 'mentorship'],
    relatedSkills: ['communication'],
    neverConfuseWith: [],
  },
  {
    canonicalName: 'problem solving',
    displayName: 'Problem Solving',
    category: 'SOFT_SKILL',
    synonyms: ['problem-solving', 'analytical thinking', 'critical thinking'],
    relatedSkills: [],
    neverConfuseWith: [],
  },
];

// Build lookup indexes
const canonicalMap = new Map<string, TaxonomyEntry>();
const aliasToCanonical = new Map<string, string>();

function cleanRaw(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

for (const entry of SKILL_TAXONOMY) {
  const cKey = cleanRaw(entry.canonicalName);
  canonicalMap.set(cKey, entry);
  aliasToCanonical.set(cKey, cKey);
  aliasToCanonical.set(cleanRaw(entry.displayName), cKey);
  for (const syn of entry.synonyms) {
    aliasToCanonical.set(cleanRaw(syn), cKey);
  }
}

export interface NormalizedSkillResult {
  original: string;
  normalized: string;
  displayName: string;
  category: JobSkillCategory | null;
  confidence: number;
  inTaxonomy: boolean;
}

export function normalizeSkill(rawName: string): NormalizedSkillResult {
  const cleaned = cleanRaw(rawName);
  const direct = aliasToCanonical.get(cleaned);
  if (direct) {
    const entry = canonicalMap.get(direct)!;
    return {
      original: rawName,
      normalized: entry.canonicalName,
      displayName: entry.displayName,
      category: entry.category,
      confidence: cleaned === entry.canonicalName ? 1 : 0.96,
      inTaxonomy: true,
    };
  }

  // Strip trailing punctuation like ".js" only when exact match not blocked
  const stripped = cleaned.replace(/\.js$/i, '');
  const strippedMatch = aliasToCanonical.get(stripped);
  if (strippedMatch) {
    const entry = canonicalMap.get(strippedMatch)!;
    return {
      original: rawName,
      normalized: entry.canonicalName,
      displayName: entry.displayName,
      category: entry.category,
      confidence: 0.92,
      inTaxonomy: true,
    };
  }

  return {
    original: rawName,
    normalized: cleaned,
    displayName: rawName.trim(),
    category: null,
    confidence: 0.85,
    inTaxonomy: false,
  };
}

export function areExplicitlyDistinctSkills(normA: string, normB: string): boolean {
  const entryA = canonicalMap.get(normA);
  const entryB = canonicalMap.get(normB);
  if (entryA?.neverConfuseWith.includes(normB)) return true;
  if (entryB?.neverConfuseWith.includes(normA)) return true;
  return false;
}

export interface SkillPairMatchResult {
  status: MatchSkillStatus;
  matchMethod: MatchMethod;
  similarityScore: number;
  normalizationConfidence: number;
}

export function compareNormalizedSkills(
  jobSkill: NormalizedSkillResult,
  candidateSkill: NormalizedSkillResult
): SkillPairMatchResult | null {
  // Guard negative confusions FIRST (e.g., Java vs JavaScript, React vs Angular, MySQL vs MongoDB)
  if (areExplicitlyDistinctSkills(jobSkill.normalized, candidateSkill.normalized)) {
    return null;
  }

  // Exact raw normalized match
  if (cleanRaw(jobSkill.original) === cleanRaw(candidateSkill.original)) {
    return {
      status: 'MATCHED',
      matchMethod: 'EXACT',
      similarityScore: 1,
      normalizationConfidence: 1,
    };
  }

  // Canonical synonym match (JS == JavaScript, PostgreSQL == Postgres, etc.)
  if (jobSkill.normalized === candidateSkill.normalized) {
    return {
      status: 'MATCHED',
      matchMethod: 'SYNONYM',
      similarityScore: 0.98,
      normalizationConfidence: Math.min(jobSkill.confidence, candidateSkill.confidence),
    };
  }

  // Related taxonomy match (e.g. Spring Boot <-> Spring Framework -> PARTIAL, never falsely exact!)
  const jobEntry = canonicalMap.get(jobSkill.normalized);
  const candEntry = canonicalMap.get(candidateSkill.normalized);
  if (
    jobEntry?.relatedSkills.includes(candidateSkill.normalized) ||
    candEntry?.relatedSkills.includes(jobSkill.normalized)
  ) {
    return {
      status: 'PARTIAL',
      matchMethod: 'TAXONOMY_RELATED',
      similarityScore: 0.65,
      normalizationConfidence: 0.78,
    };
  }

  return null;
}
