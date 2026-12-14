import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getDbPool } from '@/lib/db';

// export const runtime = 'nodejs';

const pengajuanSchema = z.object({
  nama_pemilik: z.string().trim().min(2, 'Nama pemilik minimal 2 karakter.').max(150),
  nik: z.string().trim().regex(/^\d{16}$/, 'NIK harus tepat 16 digit angka.'),
  nop_input: z
    .string()
    .trim()
    .regex(/^$|^\d{18}$/, 'NOP PBB harus tepat 18 digit angka.')
    .default(''),
  nomor_shm: z.string().trim().max(60).default(''),
  nomor_nib: z.string().trim().max(60).default(''),
  nomor_telp: z
    .string()
    .trim()
    .min(8, 'Nomor telepon minimal 8 digit.')
    .max(20, 'Nomor telepon maksimal 20 karakter.'),
  kode_rw: z
    .string()
    .trim()
    .regex(/^$|\d{1,3}$/, 'Kode RW tidak valid.')
    .default(''),
  kode_rt: z
    .string()
    .trim()
    .regex(/^$|\d{1,3}$/, 'Kode RT tidak valid.')
    .default(''),
  lat: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v !== '' ? Number(v) : null)),
  lng: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v !== '' ? Number(v) : null)),
});

function encryptNik(nikPlain: string): { encrypted: string; nikHash: string } {
  const keyHex = process.env.PII_ENCRYPTION_KEY || '';
  const salt = process.env.PII_HASH_SALT || '';

  // Fallback deterministik lokal bila env belum diset saat uji awal; wajib set env kuat di produksi
  const keyBuf =
    keyHex.length === 64
      ? Buffer.from(keyHex, 'hex')
      : crypto.createHash('sha256').update(keyHex || 'dev-fallback-key').digest();

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const ciphertext = Buffer.concat([cipher.update(nikPlain, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const encrypted = `${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext.toString('hex')}`;
  const nikHash = crypto
    .createHmac('sha256', salt || 'dev-fallback-salt')
    .update(nikPlain)
    .digest('hex');

  return { encrypted, nikHash };
}

async function savePrivatePhoto(persilId: number, file: File): Promise<string | null> {
  if (!file || file.size === 0) return null;

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Format file foto harus berupa gambar (JPG, PNG, WEBP, atau HEIC).');
  }

  const maxBytes = 10 * 1024 * 1024; // 10 MB
  if (file.size > maxBytes) {
    throw new Error('Ukuran file foto melebihi batas maksimal 10 MB.');
  }

  const extMap: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/heic': '.heic',
    'image/heif': '.heif',
  };
  const ext = extMap[file.type] || '.jpg';

  // Simpan di luar folder public/ agar tidak dapat diakses langsung via URL publik
  const privateRoot =
    process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), 'storage_private', 'pbb_bukti');
  const targetDir = path.join(privateRoot, String(persilId));
  await fs.mkdir(targetDir, { recursive: true });

  const filename = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(targetDir, filename);
  const arrayBuffer = await file.arrayBuffer();
  await fs.writeFile(fullPath, Buffer.from(arrayBuffer));

  return path.join('pbb_bukti', String(persilId), filename);
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ message: 'ID persil tidak valid.' }, { status: 400 });
  }

  const persilId = Number(id);

  try {
    const pool = getDbPool();
    const res = await pool.query<{
      persil_id: number;
      nib_bpn: string | null;
      nop_utama: string | null;
      status_pendataan: string | null;
      kode_wilayah: string | null;
      kode_kelurahan: string | null;
      kode_rw: string | null;
      kode_rt: string | null;
      luas_bpn_m2: number | null;
      jumlah_pengajuan: number;
    }>(
      `
      SELECT
        p.id AS persil_id,
        p.nib_bpn,
        p.nop_utama,
        p.status_pendataan,
        p.kode_wilayah,
        p.kode_kelurahan,
        p.kode_rw,
        p.kode_rt,
        p.luas_bpn_m2,
        COALESCE(agg.total_pengajuan, 0)::int AS jumlah_pengajuan
      FROM persil_bpn p
      LEFT JOIN (
        SELECT persil_id, COUNT(*) AS total_pengajuan
        FROM pengajuan_data_pbb
        GROUP BY persil_id
      ) agg ON agg.persil_id = p.id
      WHERE p.id = $1
      LIMIT 1
      `,
      [persilId]
    );

    if (res.rowCount === 0) {
      return NextResponse.json({ message: 'Data persil tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({
      persil: res.rows[0],
    });
  } catch (error) {
    console.error(`[GET /api/persil/${persilId}] Error:`, error);
    return NextResponse.json(
      { message: 'Gagal mengambil detail persil dari database.' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ message: 'ID persil tidak valid.' }, { status: 400 });
  }

  const persilId = Number(id);

  try {
    const formData = await req.formData();
    const rawFile = formData.get('foto_bukti');
    const fotoFile = rawFile instanceof File && rawFile.size > 0 ? rawFile : null;

    const parsed = pengajuanSchema.safeParse({
      nama_pemilik: String(formData.get('nama_pemilik') ?? ''),
      nik: String(formData.get('nik') ?? ''),
      nop_input: String(formData.get('nop_input') ?? ''),
      nomor_shm: String(formData.get('nomor_shm') ?? ''),
      nomor_nib: String(formData.get('nib_bpn') ?? ''),
      nomor_telp: String(formData.get('nomor_telp') ?? ''),
      kode_rw: String(formData.get('kode_rw') ?? ''),
      kode_rt: String(formData.get('kode_rt') ?? ''),
      lat: formData.get('lat') ? String(formData.get('lat')) : undefined,
      lng: formData.get('lng') ? String(formData.get('lng')) : undefined,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Validasi data gagal.';
      return NextResponse.json({ message: firstIssue }, { status: 400 });
    }

    const data = parsed.data;
    const hasValidCoords =
      typeof data.lat === 'number' &&
      typeof data.lng === 'number' &&
      Number.isFinite(data.lat) &&
      Number.isFinite(data.lng) &&
      data.lat >= -90 &&
      data.lat <= 90 &&
      data.lng >= -180 &&
      data.lng <= 180;

    const { encrypted: nikEncrypted, nikHash } = encryptNik(data.nik);
    const fotoStoragePath = fotoFile ? await savePrivatePhoto(persilId, fotoFile) : null;
    const rwNormalized = data.kode_rw ? data.kode_rw.padStart(3, '0') : null;
    const rtNormalized = data.kode_rt ? data.kode_rt.padStart(3, '0') : null;

    const pool = getDbPool();
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const persilCheck = await client.query<{ id: number; status_pendataan: string | null }>(
        `SELECT id, status_pendataan FROM persil_bpn WHERE id = $1 FOR UPDATE`,
        [persilId]
      );

      if (persilCheck.rowCount === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json({ message: 'Persil tidak ditemukan di master.' }, { status: 404 });
      }

      const insertPengajuan = await client.query<{ id: number }>(
        `
        INSERT INTO pengajuan_data_pbb (
          persil_id,
          nama_pemilik,
          nik_encrypted,
          nik_hash,
          nop_input,
          nomor_shm,
          nomor_nib,
          nomor_telp,
          kode_rw,
          kode_rt,
          foto_bukti_path,
          lokasi_pengisi,
          status_verifikasi
        )
        VALUES (
          $1,
          $2,
          $3,
          $4,
          NULLIF($5, ''),
          NULLIF($6, ''),
          NULLIF($7, ''),
          $8,
          $9,
          $10,
          $11,
          CASE
            WHEN $12::double precision IS NOT NULL AND $13::double precision IS NOT NULL
            THEN ST_SetSRID(ST_MakePoint($12::double precision, $13::double precision), 4326)::geometry(Point, 4326)
            ELSE NULL
          END,
          'menunggu_verifikasi_rt'
        )
        RETURNING id
        `,
        [
          persilId,
          data.nama_pemilik,
          nikEncrypted,
          nikHash,
          data.nop_input,
          data.nomor_shm,
          data.nomor_nib,
          data.nomor_telp,
          rwNormalized,
          rtNormalized,
          fotoStoragePath,
          hasValidCoords ? data.lng : null,
          hasValidCoords ? data.lat : null,
        ]
      );

      await client.query(
        `
        UPDATE persil_bpn
        SET
          status_pendataan = CASE
            WHEN status_pendataan IS NULL OR status_pendataan = 'belum_terdata'
            THEN 'menunggu_verifikasi_rt'
            ELSE status_pendataan
          END,
          kode_rw = COALESCE(kode_rw, $2),
          kode_rt = COALESCE(kode_rt, $3),
          updated_at = NOW()
        WHERE id = $1
        `,
        [persilId, rwNormalized, rtNormalized]
      );

      await client.query('COMMIT');

      return NextResponse.json(
        {
          ok: true,
          pengajuan_id: insertPengajuan.rows[0].id,
          persil_id: persilId,
          status_verifikasi: 'menunggu_verifikasi_rt',
          message: 'Pengajuan data PBB berhasil disimpan dan menunggu verifikasi RT.',
        },
        { status: 201 }
      );
    } catch (txError) {
      await client.query('ROLLBACK');
      throw txError;
    } finally {
      client.release();
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Gagal menyimpan data pengajuan ke database.';
    console.error(`[POST /api/persil/${persilId}] Error:`, error);
    return NextResponse.json({ message }, { status: 500 });
  }
}