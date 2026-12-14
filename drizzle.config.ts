import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './db/schema.ts',
  out: './db/drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL || 'postgres://postgres:sakura@127.0.0.1:5432/gis',
  },
  tablesFilter: [
    'admin_users',
    'pengajuan_data_pbb',
    'persil_bpn',
    'wilayah_administrasi',
  ],
});
