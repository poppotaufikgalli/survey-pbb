import {
  pgTable,
  index,
  foreignKey,
  check,
  bigserial,
  varchar,
  numeric,
  smallint,
  char,
  geometry,
  timestamp,
  bigint,
  text,
  jsonb,
  unique,
  boolean,
  doublePrecision,
  customType,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const wilayahAdministrasi = pgTable(
  'wilayah_administrasi',
  {
    kodeWilayah: varchar('kode_wilayah', { length: 16 }).primaryKey().notNull(),
    kodeKecamatan: varchar('kode_kecamatan', { length: 7 }).notNull(),
    kodeKelurahan: varchar('kode_kelurahan', { length: 10 }).notNull(),
    kodeRw: varchar('kode_rw', { length: 3 }),
    kodeRt: varchar('kode_rt', { length: 3 }),
    namaKecamatan: varchar('nama_kecamatan', { length: 100 }).notNull(),
    namaKelurahan: varchar('nama_kelurahan', { length: 100 }).notNull(),
    bboxGeom: geometry('bbox_geom', { type: 'polygon', srid: 4326 }),
    geom: geometry({ type: 'multipolygon', srid: 4326 }),
  },
  (table) => [
    index('idx_wilayah_bbox_gist').using(
      'gist',
      table.bboxGeom.asc().nullsLast().op('gist_geometry_ops_2d')
    ),
    index('idx_wilayah_geom_gist').using(
      'gist',
      table.geom.asc().nullsLast().op('gist_geometry_ops_2d')
    ),
    index('idx_wilayah_kel_rw_rt').using(
      'btree',
      table.kodeKelurahan.asc().nullsLast().op('text_ops'),
      table.kodeRw.asc().nullsLast().op('text_ops'),
      table.kodeRt.asc().nullsLast().op('text_ops')
    ),
  ]
);

export const persilBpn = pgTable(
  'persil_bpn',
  {
    id: bigserial({ mode: 'number' }).primaryKey().notNull(),
    nibBpn: varchar('nib_bpn', { length: 32 }),
    kodeWilayah: varchar('kode_wilayah', { length: 16 }),
    kodeKelurahan: varchar('kode_kelurahan', { length: 10 }).notNull(),
    kodeRw: varchar('kode_rw', { length: 3 }),
    kodeRt: varchar('kode_rt', { length: 3 }),
    luasBpnM2: numeric('luas_bpn_m2', { precision: 12, scale: 2 }),
    statusPendataan: varchar('status_pendataan', { length: 25 })
      .default('belum_terdata')
      .notNull(),
    jumlahPengajuan: smallint('jumlah_pengajuan').default(0).notNull(),
    nopUtama: char('nop_utama', { length: 18 }),
    geom: geometry({ type: 'multipolygon', srid: 4326 }).notNull(),
    geom3857: geometry('geom_3857', { type: 'multipolygon', srid: 3857 }).generatedAlwaysAs(
      sql`st_transform(geom, 3857)`
    ),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    tipeHakBpn: varchar('tipe_hak_bpn', { length: 30 }),
    nomorHakBpn: varchar('nomor_hak_bpn', { length: 60 }),
    objectidShp: bigint('objectid_shp', { mode: 'number' }),
    kodeKecamatan: varchar('kode_kecamatan', { length: 10 }),
  },
  (table) => [
    index('idx_persil_bpn_geom').using(
      'gist',
      table.geom.asc().nullsLast().op('gist_geometry_ops_2d')
    ),
    index('idx_persil_bpn_nib').using('btree', table.nibBpn.asc().nullsLast().op('text_ops')),
    foreignKey({
      columns: [table.kodeWilayah],
      foreignColumns: [wilayahAdministrasi.kodeWilayah],
      name: 'persil_bpn_kode_wilayah_fkey',
    }),
    check(
      'persil_bpn_status_pendataan_check',
      sql`(status_pendataan)::text = ANY ((ARRAY['belum_terdata'::character varying, 'menunggu_verifikasi_rt'::character varying, 'menunggu_verifikasi_admin'::character varying, 'perlu_revisi'::character varying, 'konflik_ganda'::character varying, 'terverifikasi'::character varying])::text[])`
    ),
  ]
);

export const pengajuanDataPbb = pgTable(
  'pengajuan_data_pbb',
  {
    id: bigserial({ mode: 'number' }).primaryKey().notNull(),
    persilId: bigint('persil_id', { mode: 'number' }),
    submittedByUserId: bigint('submitted_by_user_id', { mode: 'number' }),
    sumberPengisi: varchar('sumber_pengisi', { length: 20 }).notNull(),
    nopInput: char('nop_input', { length: 18 }).notNull(),
    namaPemilik: varchar('nama_pemilik', { length: 150 }).notNull(),
    nomorShm: varchar('nomor_shm', { length: 60 }),
    nomorNib: varchar('nomor_nib', { length: 32 }),
    nomorTelp: varchar('nomor_telp', { length: 25 }).notNull(),
    nikEncrypted: bytea('nik_encrypted').notNull(),
    nikHash: char('nik_hash', { length: 64 }).notNull(),
    nikMasked: varchar('nik_masked', { length: 20 }).notNull(),
    lokasiPengisi: geometry('lokasi_pengisi', { type: 'point', srid: 4326 }),
    jarakKePersilM: numeric('jarak_ke_persil_m', { precision: 10, scale: 2 }),
    statusVerifikasi: varchar('status_verifikasi', { length: 25 })
      .default('menunggu_rt')
      .notNull(),
    catatanVerifikator: text('catatan_verifikator'),
    verifiedByRtId: bigint('verified_by_rt_id', { mode: 'number' }),
    verifiedRtAt: timestamp('verified_rt_at', { withTimezone: true, mode: 'string' }),
    verifiedByAdminId: bigint('verified_by_admin_id', { mode: 'number' }),
    verifiedAdminAt: timestamp('verified_admin_at', { withTimezone: true, mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    kodeRw: varchar('kode_rw', { length: 3 }),
    kodeRt: varchar('kode_rt', { length: 3 }),
    fotoBuktiPath: varchar('foto_bukti_path', { length: 255 }),
    kodeWilayah: varchar('kode_wilayah', { length: 20 }),
    namaKecamatan: varchar('nama_kecamatan', { length: 120 }),
    namaKelurahan: varchar('nama_kelurahan', { length: 120 }),
    namaPemilikObjekPajak: varchar('nama_pemilik_objek_pajak', { length: 150 }),
    alamat: text(),
    nomorWa: varchar('nomor_wa', { length: 30 }),
    lokasiObjek: geometry('lokasi_objek', { type: 'point', srid: 4326 }),
    deviceInfo: jsonb('device_info').$type<Record<string, unknown>>(),
  },
  (table) => [
    index('idx_pengajuan_kode_wilayah_rw_rt').using(
      'btree',
      table.kodeWilayah.asc().nullsLast().op('text_ops'),
      table.kodeRw.asc().nullsLast().op('text_ops'),
      table.kodeRt.asc().nullsLast().op('text_ops')
    ),
    index('idx_pengajuan_lokasi_objek').using(
      'gist',
      table.lokasiObjek.asc().nullsLast().op('gist_geometry_ops_2d')
    ),
    foreignKey({
      columns: [table.persilId],
      foreignColumns: [persilBpn.id],
      name: 'pengajuan_data_pbb_persil_id_fkey',
    }).onDelete('restrict'),
  ]
);

export const adminUsers = pgTable(
  'admin_users',
  {
    id: bigserial({ mode: 'number' }).primaryKey().notNull(),
    username: varchar({ length: 60 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    namaLengkap: varchar('nama_lengkap', { length: 120 }).notNull(),
    role: varchar({ length: 30 }).default('admin').notNull(),
    kodeWilayah: varchar('kode_wilayah', { length: 20 }),
    kodeRw: varchar('kode_rw', { length: 3 }),
    kodeRt: varchar('kode_rt', { length: 3 }),
    aktif: boolean().default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [unique('admin_users_username_key').on(table.username)]
);

export const userLaporan = pgTable(
  'user_laporan',
  {
    id: bigserial({ mode: 'number' }).primaryKey().notNull(),
    persilId: bigint('persil_id', { mode: 'number' }),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    rt: varchar('rt', { length: 3 }),
    rw: varchar('rw', { length: 3 }),
    kelurahan: varchar('kelurahan', { length: 120 }),
    kodeWilayah: varchar('kode_wilayah', { length: 20 }),
    namaPelapor: varchar('nama_pelapor', { length: 150 }).notNull(),
    nomorTelpPelapor: varchar('nomor_telp_pelapor', { length: 30 }).notNull(),
    catatan: text('catatan').notNull(),
    jenisLaporan: varchar('jenis_laporan', { length: 40 })
      .default('bidang_bermasalah')
      .notNull(),
    statusLaporan: varchar('status_laporan', { length: 30 }).default('baru').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('idx_user_laporan_rw_rt').using(
      'btree',
      table.kodeWilayah.asc().nullsLast().op('text_ops'),
      table.rw.asc().nullsLast().op('text_ops'),
      table.rt.asc().nullsLast().op('text_ops')
    ),
  ]
);
