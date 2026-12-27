import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { getEnv } from '../../config/env';
import { ApiError } from '../../utils/apiError';
import type {
  ResumeContent,
  ResumePdfRenderer,
  ResumeSectionKey,
  ResumeTemplateKey,
} from './resumeGenerator.types';

function esc(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return esc(trimmed);
  return '';
}

function renderSkillRow(label: string, items: string[]): string {
  if (!items || items.length === 0) return '';
  return `<div class="skill-row"><span class="skill-label">${esc(label)}:</span> <span class="skill-items">${items.map(esc).join(', ')}</span></div>`;
}

function buildSectionHtml(key: ResumeSectionKey, content: ResumeContent): string {
  switch (key) {
    case 'summary':
      if (!content.professionalSummary.trim()) return '';
      return `
        <section class="section">
          <h2>Professional Summary</h2>
          <p class="summary">${esc(content.professionalSummary)}</p>
        </section>`;

    case 'skills': {
      const rows = [
        renderSkillRow('Programming Languages', content.skills.programmingLanguages),
        renderSkillRow('Frameworks & Libraries', content.skills.frameworks),
        renderSkillRow('Databases', content.skills.databases),
        renderSkillRow('Cloud & Infrastructure', content.skills.cloudTechnologies),
        renderSkillRow('Developer Tools', content.skills.developerTools),
        renderSkillRow('Other Technical Skills', content.skills.otherTechnicalSkills),
        renderSkillRow('Soft Skills', content.skills.softSkills),
      ].filter(Boolean);
      if (rows.length === 0) return '';
      return `
        <section class="section">
          <h2>Technical Skills</h2>
          <div class="skills-list">${rows.join('')}</div>
        </section>`;
    }

    case 'experience': {
      if (content.experience.length === 0) return '';
      const entries = content.experience
        .map((exp) => {
          const dates = `${esc(exp.startDate)} – ${exp.isCurrent || !exp.endDate ? 'Present' : esc(exp.endDate)}`;
          const bullets = [...exp.responsibilities, ...exp.achievements]
            .filter(Boolean)
            .map((b) => `<li>${esc(b)}</li>`)
            .join('');
          return `
            <div class="entry">
              <div class="entry-header">
                <div>
                  <span class="entry-title">${esc(exp.jobTitle)}</span>
                  <span class="entry-company"> — ${esc(exp.company)}</span>
                </div>
                <span class="entry-dates">${dates}</span>
              </div>
              ${exp.location ? `<div class="entry-meta">${esc(exp.location)} · ${esc(exp.employmentType.replace('_', ' '))}</div>` : ''}
              ${bullets ? `<ul class="bullets">${bullets}</ul>` : ''}
              ${exp.technologies.length ? `<div class="tech-line"><strong>Technologies:</strong> ${exp.technologies.map(esc).join(', ')}</div>` : ''}
            </div>`;
        })
        .join('');
      return `
        <section class="section">
          <h2>Experience</h2>
          ${entries}
        </section>`;
    }

    case 'projects': {
      if (content.projects.length === 0) return '';
      const entries = content.projects
        .map((proj) => {
          const links = [
            safeHref(proj.githubUrl)
              ? `<a href="${safeHref(proj.githubUrl)}">GitHub</a>`
              : '',
            safeHref(proj.liveUrl) ? `<a href="${safeHref(proj.liveUrl)}">Live Demo</a>` : '',
          ]
            .filter(Boolean)
            .join(' · ');
          const bullets = proj.achievements
            .filter(Boolean)
            .map((b) => `<li>${esc(b)}</li>`)
            .join('');
          return `
            <div class="entry">
              <div class="entry-header">
                <div>
                  <span class="entry-title">${esc(proj.name)}</span>
                  ${proj.role ? `<span class="entry-company"> · ${esc(proj.role)}</span>` : ''}
                </div>
                ${links ? `<span class="entry-links">${links}</span>` : ''}
              </div>
              ${proj.description ? `<p class="entry-desc">${esc(proj.description)}</p>` : ''}
              ${bullets ? `<ul class="bullets">${bullets}</ul>` : ''}
              ${proj.technologies.length ? `<div class="tech-line"><strong>Tech Stack:</strong> ${proj.technologies.map(esc).join(', ')}</div>` : ''}
            </div>`;
        })
        .join('');
      return `
        <section class="section">
          <h2>Projects</h2>
          ${entries}
        </section>`;
    }

    case 'education': {
      if (content.education.length === 0) return '';
      const entries = content.education
        .map((edu) => {
          const dates = `${edu.startYear} – ${edu.isCurrent || !edu.endYear ? 'Present' : edu.endYear}`;
          return `
            <div class="entry compact">
              <div class="entry-header">
                <div>
                  <span class="entry-title">${esc(edu.degree)}${edu.specialization ? ` in ${esc(edu.specialization)}` : ''}</span>
                  <span class="entry-company"> — ${esc(edu.institution)}</span>
                </div>
                <span class="entry-dates">${dates}</span>
              </div>
              ${edu.grade ? `<div class="entry-meta">Grade / CGPA: ${esc(edu.grade)}</div>` : ''}
            </div>`;
        })
        .join('');
      return `
        <section class="section">
          <h2>Education</h2>
          ${entries}
        </section>`;
    }

    case 'certifications': {
      if (content.certifications.length === 0) return '';
      const entries = content.certifications
        .map(
          (c) => `
            <div class="entry compact">
              <div class="entry-header">
                <div>
                  <span class="entry-title">${esc(c.name)}</span>
                  <span class="entry-company"> — ${esc(c.issuingOrganization)}</span>
                </div>
                <span class="entry-dates">${esc(c.issueDate)}</span>
              </div>
              ${c.credentialId ? `<div class="entry-meta">Credential ID: ${esc(c.credentialId)}</div>` : ''}
            </div>`
        )
        .join('');
      return `
        <section class="section">
          <h2>Certifications</h2>
          ${entries}
        </section>`;
    }

    case 'optional': {
      const nonEmpty = content.optionalSections.filter((s) => s.items.length > 0 && s.heading.trim());
      if (nonEmpty.length === 0) return '';
      return nonEmpty
        .map(
          (sec) => `
            <section class="section">
              <h2>${esc(sec.heading)}</h2>
              <ul class="bullets">${sec.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
            </section>`
        )
        .join('');
    }
  }
}

function getTemplateCss(templateKey: ResumeTemplateKey): string {
  const base = `
    @page { size: A4; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; color: #0f172a; line-height: 1.42; -webkit-print-color-adjust: exact; }
    a { color: inherit; text-decoration: none; }
    .header { margin-bottom: 14px; }
    .name { margin: 0; font-weight: 700; letter-spacing: -0.02em; }
    .headline { margin: 3px 0 0; }
    .contact { margin-top: 6px; font-size: 9.2pt; display: flex; flex-wrap: wrap; gap: 6px 12px; color: #334155; }
    .section { margin-top: 13px; }
    h2 { margin: 0 0 6px; text-transform: uppercase; letter-spacing: 0.06em; }
    .summary { margin: 0; font-size: 9.6pt; }
    .skills-list { display: flex; flex-direction: column; gap: 3px; font-size: 9.4pt; }
    .skill-label { font-weight: 700; }
    .entry { margin-bottom: 9px; break-inside: avoid; page-break-inside: avoid; }
    .entry.compact { margin-bottom: 6px; }
    .entry-header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
    .entry-title { font-weight: 700; font-size: 9.8pt; }
    .entry-company { font-size: 9.5pt; color: #334155; }
    .entry-dates, .entry-links { font-size: 8.8pt; color: #475569; white-space: nowrap; }
    .entry-meta { font-size: 8.7pt; color: #64748b; margin-top: 1px; }
    .entry-desc { margin: 3px 0 0; font-size: 9.3pt; }
    .bullets { margin: 4px 0 0; padding-left: 16px; font-size: 9.3pt; }
    .bullets li { margin-bottom: 2px; }
    .tech-line { margin-top: 3px; font-size: 8.8pt; color: #475569; }
  `;

  if (templateKey === 'modern-professional') {
    return `${base}
      body { font-family: "Segoe UI", Arial, Helvetica, sans-serif; font-size: 9.6pt; }
      .header { border-left: 4px solid #4338ca; padding-left: 12px; margin-bottom: 16px; }
      .name { font-size: 20pt; color: #0f172a; }
      .headline { font-size: 10.5pt; color: #4338ca; font-weight: 600; }
      h2 { font-size: 9.8pt; color: #1e1b4b; border-bottom: 1.5px solid #c7d2fe; padding-bottom: 3px; }
      .entry-links a { color: #4338ca; }
    `;
  }

  if (templateKey === 'minimal') {
    return `${base}
      body { font-family: Arial, Helvetica, sans-serif; font-size: 9.2pt; color: #111827; }
      .header { text-align: center; border-bottom: 1px solid #111827; padding-bottom: 10px; }
      .name { font-size: 18pt; }
      .headline { font-size: 9.8pt; color: #374151; }
      .contact { justify-content: center; font-size: 8.8pt; }
      h2 { font-size: 9pt; color: #111827; border-bottom: 1px solid #d1d5db; padding-bottom: 2px; }
    `;
  }

  if (templateKey === 'developer') {
    return `${base}
      body { font-family: "Segoe UI", Arial, sans-serif; font-size: 9.3pt; }
      .header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; }
      .name { font-size: 19pt; font-family: Consolas, "Courier New", monospace; }
      .headline { font-size: 9.8pt; color: #475569; }
      h2 { font-size: 9.4pt; color: #0f172a; font-family: Consolas, "Courier New", monospace; border-bottom: 1px solid #94a3b8; padding-bottom: 2px; }
      .skill-label { font-family: Consolas, "Courier New", monospace; font-size: 8.8pt; color: #1e293b; }
      .entry-links a { color: #2563eb; text-decoration: underline; }
    `;
  }

  // Default: ats-classic (pure single-column, serif-free/standard system font, zero clutter)
  return `${base}
    body { font-family: Georgia, "Times New Roman", serif; font-size: 9.6pt; color: #000000; }
    .header { border-bottom: 1.2px solid #000000; padding-bottom: 8px; }
    .name { font-size: 19pt; color: #000000; }
    .headline { font-size: 10pt; color: #222222; }
    .contact { color: #222222; }
    h2 { font-size: 9.6pt; color: #000000; border-bottom: 0.75px solid #000000; padding-bottom: 2px; }
    .entry-company, .entry-dates, .entry-meta, .tech-line { color: #222222; }
  `;
}

/**
 * Generates clean, XSS-safe, A4-paginated HTML for previewing & server-side PDF rendering.
 * Contains NO important information inside images — 100% selectable text.
 */
export function renderResumeHtml(
  content: ResumeContent,
  templateKey: ResumeTemplateKey
): string {
  const { personalInfo } = content;
  const contactItems = [
    personalInfo.email ? `<span>${esc(personalInfo.email)}</span>` : '',
    personalInfo.phone ? `<span>${esc(personalInfo.phone)}</span>` : '',
    personalInfo.location ? `<span>${esc(personalInfo.location)}</span>` : '',
    safeHref(personalInfo.linkedinUrl)
      ? `<a href="${safeHref(personalInfo.linkedinUrl)}">LinkedIn</a>`
      : '',
    safeHref(personalInfo.githubUrl)
      ? `<a href="${safeHref(personalInfo.githubUrl)}">GitHub</a>`
      : '',
    safeHref(personalInfo.portfolioUrl)
      ? `<a href="${safeHref(personalInfo.portfolioUrl)}">Portfolio</a>`
      : '',
  ].filter(Boolean);

  // For developer template, gently elevate skills & projects if user kept default order
  let order: ResumeSectionKey[] = [...content.sectionOrder];
  if (
    templateKey === 'developer' &&
    order[0] === 'summary' &&
    order[1] === 'skills' &&
    order[2] === 'experience' &&
    order[3] === 'projects'
  ) {
    order = ['summary', 'skills', 'projects', 'experience', 'education', 'certifications', 'optional'];
  }

  const sectionsHtml = order.map((key) => buildSectionHtml(key, content)).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(personalInfo.fullName)} — Resume</title>
  <style>${getTemplateCss(templateKey)}</style>
</head>
<body>
  <header class="header">
    <h1 class="name">${esc(personalInfo.fullName)}</h1>
    ${personalInfo.headline ? `<p class="headline">${esc(personalInfo.headline)}</p>` : ''}
    <div class="contact">${contactItems.join('')}</div>
  </header>
  <main>
    ${sectionsHtml}
  </main>
</body>
</html>`;
}

function findLocalBrowserExecutable(): string | null {
  const env = getEnv();
  const candidates = [
    env.PUPPETEER_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter((p): p is string => Boolean(p && p.trim()));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export class PuppeteerResumePdfRenderer implements ResumePdfRenderer {
  async renderPdf(html: string): Promise<Buffer> {
    const executablePath = findLocalBrowserExecutable();
    if (!executablePath) {
      throw ApiError.internal(
        'PDF rendering browser not found. Install Chrome/Edge or set PUPPETEER_EXECUTABLE_PATH in backend/.env.'
      );
    }

    const browser = await puppeteer.launch({
      executablePath,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
    });

    try {
      const page = await browser.newPage();
      await page.setJavaScriptEnabled(false);
      await page.setContent(html, { waitUntil: 'load' });
      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '12mm', right: '12mm', bottom: '12mm', left: '12mm' },
      });
      return Buffer.from(pdfBytes);
    } finally {
      await browser.close();
    }
  }
}
