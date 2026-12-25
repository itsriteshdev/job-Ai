import crypto from 'node:crypto';

export function buildWorkspaceSlug(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const suffix = crypto.randomBytes(4).toString('hex');
  return `${base || 'workspace'}-${suffix}`;
}
