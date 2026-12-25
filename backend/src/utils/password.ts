import bcrypt from 'bcryptjs';
import { getEnv } from '../config/env';

export async function hashPassword(plainPassword: string): Promise<string> {
  const { BCRYPT_SALT_ROUNDS } = getEnv();
  return bcrypt.hash(plainPassword, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(plainPassword: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}
