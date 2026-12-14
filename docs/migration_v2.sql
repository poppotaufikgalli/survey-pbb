-- Migrasi v2: Penyesuaian pengajuan_data_pbb & penambahan admin_users
ALTER TABLE pengajuan_data_pbb
  ALTER COLUMN persil_id DROP NOT NULL,
  ALTER COLUMN submitted_by_user_id DROP NOT NULL;

ALTER TABLE pengajuan_data_pbb
  ADD COLUMN IF NOT EXISTS kode_wilayah VARCHAR(20),
  ADD COLUMN IF NOT EXISTS nama_kecamatan VARCHAR(120),
  ADD COLUMN IF NOT EXISTS nama_kelurahan VARCHAR(120),
  ADD COLUMN IF NOT EXISTS nama_pemilik_objek_pajak VARCHAR(150),
  ADD COLUMN IF NOT EXISTS alamat TEXT,
  ADD COLUMN IF NOT EXISTS nomor_wa VARCHAR(30),
  ADD COLUMN IF NOT EXISTS lokasi_objek geometry(Point, 4326),
  ADD COLUMN IF NOT EXISTS device_info JSONB;

CREATE INDEX IF NOT EXISTS idx_pengajuan_kode_wilayah_rw_rt
  ON pengajuan_data_pbb (kode_wilayah, kode_rw, kode_rt);

CREATE INDEX IF NOT EXISTS idx_pengajuan_lokasi_objek
  ON pengajuan_data_pbb USING GIST (lokasi_objek);

CREATE TABLE IF NOT EXISTS admin_users (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(60) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  nama_lengkap VARCHAR(120) NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'admin',
  kode_wilayah VARCHAR(20),
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
