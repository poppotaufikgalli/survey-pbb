import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq, or, sql, SQL } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { pengajuanDataPbb, persilBpn, wilayahAdministrasi } from '@/db/schema';
import { encryptNik } from '@/lib/crypto-pii';

const submitSchema = z.object({
  nop: z
    .string()
    .trim()
    .regex(/^\d{18}$/, 'NOP wajib diisi tepat 18 digit angka.'),
  nomor_nib: z.string().trim().max(60).optional().default(''),
  nama_pemilik: z
    .string()
    .trim()
    .min(2, 'Nama wajib pajak minimal 2 karakter.')
    .max(150),
  nik: z
    .string()
    .trim()
    .regex(/^\d{16}$/, 'NIK wajib diisi tepat 16 digit angka.'),
  nama_pemilik_objek_pajak: z
    .string()
    .trim()
    .min(2, 'Nama pemilik objek pajak minimal 2 karakter.')
    .max(150),
  alamat: z.string().trim().min(3, 'Alamat minimal 3 karakter.').max(500),
  rt: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, 'RT wajib diisi (1-3 digit angka).'),
  rw: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, 'RW wajib diisi (1-3 digit angka).'),
  nomor_wa: z
    .string()
    .trim()
    .min(8, 'Nomor WhatsApp minimal 8 digit.')
    .max(25, 'Nomor WhatsApp maksimal 25 karakter.'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  gps_lat: z.number().min(-90).max(90).nullable().optional(),
  gps_lng: z.number().min(-180).max(180).nullable().optional(),
  persil_id: z.number().int().positive().nullable().optional(),
  device_info: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = submitSchema.safeParse(body);

    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || 'Input form tidak valid.';
      return NextResponse.json(
        { message: firstErr, issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = getDb();
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();

    const [wil] = await db
      .select({
        namaKecamatan: wilayahAdministrasi.namaKecamatan,
        namaKelurahan: wilayahAdministrasi.namaKelurahan,
      })
      .from(wilayahAdministrasi)
      .where(eq(wilayahAdministrasi.kodeWilayah, kodeWilayah))
      .limit(1);

    let matchedPersilId: number | null = data.persil_id ?? null;
    if (!matchedPersilId) {
      const [locMatch] = await db
        .select({ id: persilBpn.id })
        .from(persilBpn)
        .where(
          sql`${persilBpn.kodeWilayah} = ${kodeWilayah} AND ${persilBpn.geom} IS NOT NULL AND ST_Contains(ST_Transform(${persilBpn.geom}, 4326), ST_SetSRID(ST_Point(${data.lng}, ${data.lat}), 4326))`
        )
        .limit(1);
      matchedPersilId = locMatch?.id ?? null;
    }

    if (!matchedPersilId && data.nomor_nib) {
      const [nibMatch] = await db
        .select({ id: persilBpn.id })
        .from(persilBpn)
        .where(
          sql`${persilBpn.kodeWilayah} = ${kodeWilayah} AND LOWER(TRIM(${persilBpn.nibBpn})) = LOWER(TRIM(${data.nomor_nib}))`
        )
        .limit(1);
      matchedPersilId = nibMatch?.id ?? null;
    }

    // Cegah pengisian ganda: periksa apakah persil / NIB / lokasi sudah pernah diisi
    if (matchedPersilId !== null) {
      const [persilRow] = await db
        .select({
          jumlahPengajuan: persilBpn.jumlahPengajuan,
          statusPendataan: persilBpn.statusPendataan,
        })
        .from(persilBpn)
        .where(eq(persilBpn.id, matchedPersilId))
        .limit(1);

      if (
        persilRow &&
        (persilRow.jumlahPengajuan > 0 || persilRow.statusPendataan !== 'belum_terdata')
      ) {
        return NextResponse.json(
          { message: 'Bidang persil ini sudah diisi dan tidak dapat diisi ulang.' },
          { status: 409 }
        );
      }
    }

    const dupConditions: SQL[] = [
      sql`(${pengajuanDataPbb.lokasiObjek} IS NOT NULL AND ST_DWithin(${pengajuanDataPbb.lokasiObjek}::geography, ST_SetSRID(ST_Point(${data.lng}, ${data.lat}), 4326)::geography, 15))`,
    ];
    if (matchedPersilId !== null) {
      dupConditions.push(eq(pengajuanDataPbb.persilId, matchedPersilId));
    }
    if (data.nomor_nib) {
      dupConditions.push(
        sql`LOWER(TRIM(${pengajuanDataPbb.nomorNib})) = LOWER(TRIM(${data.nomor_nib}))`
      );
    }

    const [existingSub] = await db
      .select({ id: pengajuanDataPbb.id })
      .from(pengajuanDataPbb)
      .where(or(...dupConditions))
      .limit(1);

    if (existingSub) {
      return NextResponse.json(
        { message: 'Bidang/lokasi ini sudah memiliki data pengajuan sebelumnya.' },
        { status: 409 }
      );
    }

    const { encryptedBuffer, nikHash, nikMasked } = encryptNik(data.nik);
    const rtPad = data.rt.padStart(3, '0');
    const rwPad = data.rw.padStart(3, '0');

    const deviceInfo = {
      ...(data.device_info || {}),
      userAgentHeader: req.headers.get('user-agent') || null,
      submittedAtIso: new Date().toISOString(),
    };

    const hasGps =
      data.gps_lat !== null &&
      data.gps_lat !== undefined &&
      data.gps_lng !== null &&
      data.gps_lng !== undefined;

    const inserted = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(pengajuanDataPbb)
        .values({
          persilId: matchedPersilId,
          submittedByUserId: null,
          sumberPengisi: 'pemilik_rumah',
          nopInput: data.nop,
          namaPemilik: data.nama_pemilik,
          namaPemilikObjekPajak: data.nama_pemilik_objek_pajak,
          nomorNib: data.nomor_nib || null,
          nomorTelp: data.nomor_wa,
          nomorWa: data.nomor_wa,
          nikEncrypted: encryptedBuffer,
          nikHash,
          nikMasked,
          alamat: data.alamat,
          kodeWilayah,
          namaKecamatan: wil?.namaKecamatan || null,
          namaKelurahan: wil?.namaKelurahan || null,
          kodeRw: rwPad,
          kodeRt: rtPad,
          lokasiObjek: sql`ST_SetSRID(ST_Point(${data.lng}, ${data.lat}), 4326)`,
          lokasiPengisi: hasGps
            ? sql`ST_SetSRID(ST_Point(${data.gps_lng!}, ${data.gps_lat!}), 4326)`
            : null,
          jarakKePersilM: hasGps
            ? sql`ROUND(ST_Distance(ST_SetSRID(ST_Point(${data.lng}, ${data.lat}), 4326)::geography, ST_SetSRID(ST_Point(${data.gps_lng!}, ${data.gps_lat!}), 4326)::geography)::numeric, 2)`
            : null,
          deviceInfo,
          statusVerifikasi: 'menunggu_rt',
        })
        .returning({
          id: pengajuanDataPbb.id,
          createdAt: pengajuanDataPbb.createdAt,
        });

      if (matchedPersilId !== null) {
        await tx
          .update(persilBpn)
          .set({
            jumlahPengajuan: sql`${persilBpn.jumlahPengajuan} + 1`,
            statusPendataan: sql`CASE WHEN ${persilBpn.statusPendataan} = 'belum_terdata' THEN 'menunggu_verifikasi_rt' ELSE ${persilBpn.statusPendataan} END`,
            updatedAt: sql`NOW()`,
          })
          .where(eq(persilBpn.id, matchedPersilId));
      }

      return row;
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Data objek pajak berhasil disimpan ke database.',
        id: inserted.id,
        persil_id: matchedPersilId,
        created_at: inserted.createdAt,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/pengajuan] Error:', error);
    return NextResponse.json(
      { message: 'Gagal menyimpan data ke database PostgreSQL.' },
      { status: 500 }
    );
  }
}
