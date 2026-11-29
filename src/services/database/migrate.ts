/**
 * Version-Controlled SQL Migration Runner
 *
 * Applies SQL migrations from `drizzle/migrations` against PostgreSQL.
 * Usage: `npm run db:migrate`
 *
 * Security: Never prints or logs connection strings, passwords, or secrets.
 */

import fs from 'node:fs';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

export function resolveSecret(key: string, trim = true): string | undefined {
  const envVal = process.env[key];
  if (envVal && (trim ? envVal.trim() : envVal)) {
    return trim ? envVal.trim() : envVal;
  }
  // In AI Studio Cloud Run, user secrets are injected into the dev server process
  try {
    const pids = fs.readdirSync('/proc').filter((p) => /^[0-9]+$/.test(p));
    for (const pid of pids) {
      try {
        const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8');
        if (cmd.includes('next')) {
          const env = fs.readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0');
          for (const line of env) {
            if (line.startsWith(`${key}=`)) {
              const raw = line.slice(key.length + 1);
              const processed = trim ? raw.trim() : raw;
              if (processed) {
                process.env[key] = processed;
                return processed;
              }
            }
          }
        }
      } catch {
        // Process may have exited or cannot be inspected
      }
    }
  } catch {
    // Non-Linux or restricted filesystem
  }
  return undefined;
}

export function resolveDatabaseUrl(): string | undefined {
  return resolveSecret('DATABASE_URL');
}

export function sanitizeDatabaseError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unknown database error';
  return raw
    .replace(/postgres(ql)?:\/\/[^\s'"]+/gi, '[REDACTED_DATABASE_URL]')
    .replace(/password=[^\s&'"]+/gi, 'password=[REDACTED]');
}

export async function runMigrations(): Promise<void> {
  const connectionString = resolveDatabaseUrl();
  if (!connectionString) {
    console.error('Error: DATABASE_URL environment variable is required to run migrations.');
    process.exit(1);
  }

  const migrationClient = postgres(connectionString, {
    max: 1,
    connect_timeout: 15,
  });
  const db = drizzle(migrationClient);

  try {
    const migrationsFolder = path.resolve(process.cwd(), 'drizzle', 'migrations');
    console.log(`Applying migrations from ${migrationsFolder}...`);
    await migrate(db, { migrationsFolder });
    console.log('PostgreSQL migrations applied successfully.');
  } catch (err) {
    console.error('Migration execution failed:', sanitizeDatabaseError(err));
    process.exit(1);
  } finally {
    await migrationClient.end();
  }
}

const isDirectExecution =
  Boolean(process.argv[1]?.endsWith('migrate.ts') || process.argv[1]?.endsWith('migrate.js'));

if (isDirectExecution) {
  runMigrations().catch((err) => {
    console.error('Migration execution failed:', sanitizeDatabaseError(err));
    process.exit(1);
  });
}
