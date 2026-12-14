import { Pool } from 'pg';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '@/db/schema';

declare global {
  var __pbbPgPool: Pool | undefined;
}

export function getDbPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL belum diatur pada environment.');
  }

  if (!global.__pbbPgPool) {
    global.__pbbPgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 15,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }

  return global.__pbbPgPool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  return drizzle(getDbPool(), { schema });
}
