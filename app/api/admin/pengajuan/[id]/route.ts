import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { pengajuanDataPbb, persilBpn } from '@/db/schema';
import { getAdminSession } from '@/lib/admin-auth';
import { decryptNik, encryptNik } from '@/lib/crypto-pii';

const updateSchema = z.object({
  nop_input: z
    .string()
    .trim()
    .regex(/^\d{18}$/, 'NOP harus 18 digit angka.'),
  nomor_nib: z.string().trim().max(60).optional().default(''),
  nama_pemilik: z.string().trim().min(2).max(150),
  nama_pemilik_objek_pajak: z.string().trim().min(2).max(150),
  nik: z
    .string()
    .trim()
    .regex(/^$|^\d{16}$/, 'NIK harus 16 digit angka.')
    .optional()
    .default(''),
  alamat: z.string().trim().min(3).max(500),
  kode_rw: z.string().trim().regex(/^\d{1,3}$/, 'RW harus 1-3 digit.'),
  kode_rt: z.string().trim().regex(/^\d{1,3}$/, 'RT harus 1-3 digit.'),
  nomor_wa: z.string().trim().min(8).max(25),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  status_verifikasi: z.enum([
    'draft',
    'menunggu_rt',
    'ditolak_rt',
    'disetujui_rt',
    'ditolak_admin',
    'terverifikasi_final',
  ]),
  catatan_verifikator: z.string().trim().max(1000).optional().default(''),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ message: 'ID tidak valid.' }, { status: 400 });
  }

  try {
    const db = getDb();
    const [row] = await db
      .select({
        id: pengajuanDataPbb.id,
        persil_id: pengajuanDataPbb.persilId,
        nop_input: sql<string>`TRIM(${pengajuanDataPbb.nopInput})`,
        nomor_nib: pengajuanDataPbb.nomorNib,
        nama_pemilik: pengajuanDataPbb.namaPemilik,
        nama_pemilik_objek_pajak: pengajuanDataPbb.namaPemilikObjekPajak,
        nikEncrypted: pengajuanDataPbb.nikEncrypted,
        nik_masked: pengajuanDataPbb.nikMasked,
        alamat: pengajuanDataPbb.alamat,
        kode_wilayah: pengajuanDataPbb.kodeWilayah,
        nama_kecamatan: pengajuanDataPbb.namaKecamatan,
        nama_kelurahan: pengajuanDataPbb.namaKelurahan,
        kode_rw: pengajuanDataPbb.kodeRw,
        kode_rt: pengajuanDataPbb.kodeRt,
        nomor_wa: sql<string>`COALESCE(${pengajuanDataPbb.nomorWa}, ${pengajuanDataPbb.nomorTelp})`,
        status_verifikasi: pengajuanDataPbb.statusVerifikasi,
        catatan_verifikator: pengajuanDataPbb.catatanVerifikator,
        lat: sql<number | null>`CASE WHEN ${pengajuanDataPbb.lokasiObjek} IS NOT NULL THEN ST_Y(${pengajuanDataPbb.lokasiObjek}) ELSE NULL END`,
        lng: sql<number | null>`CASE WHEN ${pengajuanDataPbb.lokasiObjek} IS NOT NULL THEN ST_X(${pengajuanDataPbb.lokasiObjek}) ELSE NULL END`,
        gps_lat: sql<number | null>`CASE WHEN ${pengajuanDataPbb.lokasiPengisi} IS NOT NULL THEN ST_Y(${pengajuanDataPbb.lokasiPengisi}) ELSE NULL END`,
        gps_lng: sql<number | null>`CASE WHEN ${pengajuanDataPbb.lokasiPengisi} IS NOT NULL THEN ST_X(${pengajuanDataPbb.lokasiPengisi}) ELSE NULL END`,
        device_info: pengajuanDataPbb.deviceInfo,
        created_at: pengajuanDataPbb.createdAt,
        updated_at: pengajuanDataPbb.updatedAt,
      })
      .from(pengajuanDataPbb)
      .where(eq(pengajuanDataPbb.id, Number(id)))
      .limit(1);

    if (!row) {
      return NextResponse.json({ message: 'Data tidak ditemukan.' }, { status: 404 });
    }

    if (
      session.role === 'rt' &&
      (row.kode_rw !== session.kode_rw?.padStart(3, '0') ||
        row.kode_rt !== session.kode_rt?.padStart(3, '0'))
    ) {
      return NextResponse.json(
        { message: 'Akses ditolak: data bukan milik RT/RW Anda.' },
        { status: 403 }
      );
    }

    const { nikEncrypted, ...rest } = row;
    const nikPlain = decryptNik(nikEncrypted);

    return NextResponse.json({
      item: {
        ...rest,
        nik: nikPlain || '',
      },
    });
  } catch (error) {
    console.error('[GET /api/admin/pengajuan/[id]] Error:', error);
    return NextResponse.json({ message: 'Gagal memuat detail pengajuan.' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ message: 'ID tidak valid.' }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { message: parsed.error.issues[0]?.message || 'Input update tidak valid.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = getDb();
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();
    const isRt = session.role === 'rt';

    if (isRt) {
      const [existing] = await db
        .select({
          kodeRw: pengajuanDataPbb.kodeRw,
          kodeRt: pengajuanDataPbb.kodeRt,
        })
        .from(pengajuanDataPbb)
        .where(eq(pengajuanDataPbb.id, Number(id)))
        .limit(1);

      if (!existing) {
        return NextResponse.json({ message: 'Data tidak ditemukan.' }, { status: 404 });
      }
      if (
        existing.kodeRw !== session.kode_rw?.padStart(3, '0') ||
        existing.kodeRt !== session.kode_rt?.padStart(3, '0')
      ) {
        return NextResponse.json(
          { message: 'Akses ditolak: data bukan milik RT/RW Anda.' },
          { status: 403 }
        );
      }
      if (!['menunggu_rt', 'disetujui_rt', 'ditolak_rt'].includes(d.status_verifikasi)) {
        return NextResponse.json(
          { message: 'Hak akses RT hanya dapat mengubah status verifikasi tingkat RT.' },
          { status: 403 }
        );
      }
    }

    const [locMatch] = await db
      .select({ id: persilBpn.id })
      .from(persilBpn)
      .where(
        sql`${persilBpn.kodeWilayah} = ${kodeWilayah} AND ${persilBpn.geom} IS NOT NULL AND ST_Contains(ST_Transform(${persilBpn.geom}, 4326), ST_SetSRID(ST_Point(${d.lng}, ${d.lat}), 4326))`
      )
      .limit(1);

    const matchedPersilId = locMatch?.id ?? null;
    const rwPad = isRt ? session.kode_rw!.padStart(3, '0') : d.kode_rw.padStart(3, '0');
    const rtPad = isRt ? session.kode_rt!.padStart(3, '0') : d.kode_rt.padStart(3, '0');
    const nikUpdate = d.nik ? encryptNik(d.nik) : null;

    const result = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(pengajuanDataPbb)
        .set({
          ...(matchedPersilId !== null ? { persilId: matchedPersilId } : {}),
          nopInput: d.nop_input,
          nomorNib: d.nomor_nib || null,
          namaPemilik: d.nama_pemilik,
          namaPemilikObjekPajak: d.nama_pemilik_objek_pajak,
          ...(nikUpdate
            ? {
                nikEncrypted: nikUpdate.encryptedBuffer,
                nikHash: nikUpdate.nikHash,
                nikMasked: nikUpdate.nikMasked,
              }
            : {}),
          alamat: d.alamat,
          kodeRw: rwPad,
          kodeRt: rtPad,
          nomorTelp: d.nomor_wa,
          nomorWa: d.nomor_wa,
          lokasiObjek: sql`ST_SetSRID(ST_Point(${d.lng}, ${d.lat}), 4326)`,
          statusVerifikasi: d.status_verifikasi,
          catatanVerifikator: d.catatan_verifikator || null,
          ...(isRt
            ? {
                verifiedByRtId: session.id,
                verifiedRtAt: sql`NOW()`,
              }
            : {
                verifiedByAdminId: session.id,
                verifiedAdminAt: sql`NOW()`,
              }),
          updatedAt: sql`NOW()`,
        })
        .where(eq(pengajuanDataPbb.id, Number(id)))
        .returning({
          id: pengajuanDataPbb.id,
          persilId: pengajuanDataPbb.persilId,
          updatedAt: pengajuanDataPbb.updatedAt,
        });

      if (!updated) return null;

      if (updated.persilId && d.status_verifikasi === 'terverifikasi_final') {
        await tx
          .update(persilBpn)
          .set({
            statusPendataan: 'terverifikasi',
            nopUtama: d.nop_input,
            updatedAt: sql`NOW()`,
          })
          .where(eq(persilBpn.id, updated.persilId));
      }

      return updated;
    });

    if (!result) {
      return NextResponse.json({ message: 'Data tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Data berhasil diperbarui.',
      updated_at: result.updatedAt,
      persil_id: result.persilId,
    });
  } catch (error) {
    console.error('[PATCH /api/admin/pengajuan/[id]] Error:', error);
    return NextResponse.json({ message: 'Gagal memperbarui data.' }, { status: 500 });
  }
}
