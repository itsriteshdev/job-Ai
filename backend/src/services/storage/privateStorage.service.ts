import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { StorageProvider } from '@prisma/client';
import { getEnv } from '../../config/env';
import { ApiError } from '../../utils/apiError';

export interface StoredObject {
  provider: StorageProvider;
  storageKey: string;
  checksumSha256: string;
}

export interface PrivateStorageService {
  readonly provider: StorageProvider;
  putObject(params: {
    tenantId: string;
    extension: 'pdf' | 'docx';
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredObject>;
  getObject(storageKey: string): Promise<Buffer>;
  deleteObject(storageKey: string): Promise<void>;
}

function buildSafeStorageKey(tenantId: string, extension: 'pdf' | 'docx'): string {
  const safeTenant = tenantId.replace(/[^a-zA-Z0-9-]/g, '');
  const uniqueName = `${crypto.randomUUID()}.${extension}`;
  return `${safeTenant}/${uniqueName}`;
}

function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Local private filesystem storage adapter (outside any public web root).
 * Ideal for local development and tests while keeping storage keys private.
 */
export class LocalPrivateStorageService implements PrivateStorageService {
  public readonly provider: StorageProvider = 'LOCAL_PRIVATE';
  private readonly rootDir: string;

  constructor(rootDir?: string) {
    this.rootDir = path.resolve(process.cwd(), rootDir ?? getEnv().LOCAL_STORAGE_DIR);
  }

  private resolveSafePath(storageKey: string): string {
    const resolved = path.resolve(this.rootDir, storageKey);
    const normalizedRoot = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;
    if (!resolved.startsWith(normalizedRoot)) {
      throw ApiError.badRequest('Invalid storage reference.', undefined, 'INVALID_STORAGE_KEY');
    }
    return resolved;
  }

  async putObject(params: {
    tenantId: string;
    extension: 'pdf' | 'docx';
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredObject> {
    const storageKey = buildSafeStorageKey(params.tenantId, params.extension);
    const targetPath = this.resolveSafePath(storageKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, params.buffer, { mode: 0o600 });

    return {
      provider: this.provider,
      storageKey,
      checksumSha256: computeSha256(params.buffer),
    };
  }

  async getObject(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      return await fs.readFile(targetPath);
    } catch {
      throw ApiError.notFound('Stored resume file could not be found.', 'FILE_NOT_FOUND');
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.unlink(targetPath);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') {
        throw err;
      }
    }
  }
}

/**
 * Supabase Storage adapter targeting a strictly private bucket.
 * Never generates or stores public URLs.
 */
export class SupabasePrivateStorageService implements PrivateStorageService {
  public readonly provider: StorageProvider = 'SUPABASE';

  private getConfig() {
    const env = getEnv();
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw ApiError.internal('Supabase private storage is not configured.');
    }
    return {
      baseUrl: env.SUPABASE_URL.replace(/\/$/, ''),
      serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
      bucket: env.SUPABASE_STORAGE_BUCKET,
    };
  }

  async putObject(params: {
    tenantId: string;
    extension: 'pdf' | 'docx';
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredObject> {
    const { baseUrl, serviceRoleKey, bucket } = this.getConfig();
    const storageKey = buildSafeStorageKey(params.tenantId, params.extension);

    const res = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${storageKey}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
        'Content-Type': params.mimeType,
        'x-upsert': 'false',
      },
      body: new Uint8Array(params.buffer),
    });

    if (!res.ok) {
      throw ApiError.internal('Failed to upload resume to private storage.');
    }

    return {
      provider: this.provider,
      storageKey,
      checksumSha256: computeSha256(params.buffer),
    };
  }

  async getObject(storageKey: string): Promise<Buffer> {
    const { baseUrl, serviceRoleKey, bucket } = this.getConfig();
    const res = await fetch(`${baseUrl}/storage/v1/object/authenticated/${bucket}/${storageKey}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
      },
    });

    if (res.status === 404) {
      throw ApiError.notFound('Stored resume file could not be found.', 'FILE_NOT_FOUND');
    }
    if (!res.ok) {
      throw ApiError.internal('Failed to retrieve resume from private storage.');
    }

    return Buffer.from(await res.arrayBuffer());
  }

  async deleteObject(storageKey: string): Promise<void> {
    const { baseUrl, serviceRoleKey, bucket } = this.getConfig();
    const res = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${storageKey}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        apikey: serviceRoleKey,
      },
    });

    if (!res.ok && res.status !== 404) {
      throw ApiError.internal('Failed to remove resume from private storage.');
    }
  }
}

export function createStorageService(): PrivateStorageService {
  const env = getEnv();
  if (env.STORAGE_PROVIDER === 'supabase') {
    return new SupabasePrivateStorageService();
  }
  if (env.STORAGE_PROVIDER === 's3') {
    // S3-compatible provider hook; falls back to explicit configuration error until AWS SDK credentials are wired.
    throw new Error(
      'STORAGE_PROVIDER=s3 requires S3 credentials and @aws-sdk/client-s3. Use STORAGE_PROVIDER=local or supabase for Phase 2.'
    );
  }
  return new LocalPrivateStorageService(env.LOCAL_STORAGE_DIR);
}
