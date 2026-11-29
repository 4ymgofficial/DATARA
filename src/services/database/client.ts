/**
 * PostgreSQL & Drizzle ORM Connection Module
 *
 * Uses `postgres` (postgres-js) with connection pooling and graceful
 * build-time/unconfigured handling so `next build` succeeds when DATABASE_URL
 * has not yet been provided.
 */

import { sql } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import * as schema from './schema/index';

export type AppDatabase = PostgresJsDatabase<typeof schema>;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('PostgreSQL DATABASE_URL environment variable is not configured.');
    this.name = 'DatabaseNotConfiguredError';
  }
}

interface GlobalDatabaseCache {
  __pgSqlClient?: Sql;
  __drizzleDb?: AppDatabase;
}

const globalForDb = globalThis as unknown as GlobalDatabaseCache;

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && url.length > 0);
}

export function getDb(): AppDatabase {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new DatabaseNotConfiguredError();
  }

  if (!globalForDb.__drizzleDb) {
    const pgClient =
      globalForDb.__pgSqlClient ??
      postgres(connectionString, {
        max: process.env.NODE_ENV === 'production' ? 10 : 5,
        idle_timeout: 20,
        connect_timeout: 10,
      });

    globalForDb.__pgSqlClient = pgClient;
    globalForDb.__drizzleDb = drizzle(pgClient, { schema });
  }

  return globalForDb.__drizzleDb;
}

export function getDbOrNull(): AppDatabase | null {
  if (!isDatabaseConfigured()) {
    return null;
  }
  return getDb();
}

export interface DatabaseHealth {
  readonly configured: boolean;
  readonly reachable: boolean;
  readonly driver: 'postgres-drizzle';
  readonly phaseNote: string;
}

export function getDatabaseHealth(): DatabaseHealth {
  const configured = isDatabaseConfigured();
  return {
    configured,
    reachable: false,
    driver: 'postgres-drizzle',
    phaseNote: configured
      ? 'DATABASE_URL configured for PostgreSQL + Drizzle ORM.'
      : 'PostgreSQL DATABASE_URL is not yet configured.',
  };
}

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  if (!isDatabaseConfigured()) {
    return getDatabaseHealth();
  }

  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return {
      configured: true,
      reachable: true,
      driver: 'postgres-drizzle',
      phaseNote: 'PostgreSQL connection verified via SELECT 1.',
    };
  } catch {
    return {
      configured: true,
      reachable: false,
      driver: 'postgres-drizzle',
      phaseNote: 'DATABASE_URL is set, but PostgreSQL did not respond to health check.',
    };
  }
}
