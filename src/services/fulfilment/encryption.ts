/**
 * AES-256-GCM Authenticated Encryption for Supplier Credentials
 *
 * Encrypts sensitive API tokens and secrets at rest in PostgreSQL.
 * Requires SUPPLIER_CREDENTIALS_KEY (>= 32 bytes) in server environment.
 */

import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

function resolveEncryptionKey(): Buffer {
  const secret = process.env.SUPPLIER_CREDENTIALS_KEY?.trim();
  if (secret && secret.length >= 32) {
    return crypto.createHash('sha256').update(secret).digest();
  }
  // In development/test environments where SUPPLIER_CREDENTIALS_KEY is unset,
  // derive a deterministic local key from BETTER_AUTH_SECRET or fallback.
  const fallback = process.env.BETTER_AUTH_SECRET?.trim() || 'DATARA_LOCAL_SUPPLIER_FALLBACK_KEY_32BYTES!';
  return crypto.createHash('sha256').update(fallback).digest();
}

export interface EncryptedPayload {
  readonly ciphertext: string;
  readonly iv: string;
  readonly tag: string;
  readonly fingerprint: string;
}

export function encryptCredential(plaintext: string): EncryptedPayload {
  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  const ciphertext = encrypted.toString('hex');
  const fingerprint = crypto.createHash('sha256').update(plaintext).digest('hex').slice(0, 16);

  return {
    ciphertext,
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    fingerprint,
  };
}

export function decryptCredential(payload: EncryptedPayload): string {
  const key = resolveEncryptionKey();
  const iv = Buffer.from(payload.iv, 'hex');
  const tag = Buffer.from(payload.tag, 'hex');
  const ciphertext = Buffer.from(payload.ciphertext, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
