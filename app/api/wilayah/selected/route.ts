import { NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { persilBpn, wilayahAdministrasi } from '@/db/schema';

export async function GET() {
  try {
    const db = getDb();
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();

    const [wilayah] = await db
      .select({
        kode_wilayah: wilayahAdministrasi.kodeWilayah,
        kode_kecamatan: wilayahAdministrasi.kodeKecamatan,
        kode_kelurahan: wilayahAdministrasi.kodeKelurahan,
        nama_kecamatan: wilayahAdministrasi.namaKecamatan,
        nama_kelurahan: wilayahAdministrasi.namaKelurahan,
        bbox: sql<[number, number, number, number] | null>`CASE WHEN ${wilayahAdministrasi.geom} IS NOT NULL THEN ARRAY[ST_XMin(ST_Transform(${wilayahAdministrasi.geom}, 4326)), ST_YMin(ST_Transform(${wilayahAdministrasi.geom}, 4326)), ST_XMax(ST_Transform(${wilayahAdministrasi.geom}, 4326)), ST_YMax(ST_Transform(${wilayahAdministrasi.geom}, 4326))]::float8[] ELSE NULL END`,
      })
      .from(wilayahAdministrasi)
      .where(eq(wilayahAdministrasi.kodeWilayah, kodeWilayah))
      .limit(1);

    const rtrw = await db
      .select({
        kode_rw: sql<string>`COALESCE(NULLIF(TRIM(${persilBpn.kodeRw}), ''), '000')`,
        kode_rt: sql<string>`COALESCE(NULLIF(TRIM(${persilBpn.kodeRt}), ''), '000')`,
        total_bidang: sql<number>`COUNT(*)::int`,
        sudah_diisi: sql<number>`COUNT(*) FILTER (WHERE ${persilBpn.statusPendataan} <> 'belum_terdata' OR ${persilBpn.jumlahPengajuan} > 0)::int`,
      })
      .from(persilBpn)
      .where(eq(persilBpn.kodeWilayah, kodeWilayah))
      .groupBy(
        sql`COALESCE(NULLIF(TRIM(${persilBpn.kodeRw}), ''), '000')`,
        sql`COALESCE(NULLIF(TRIM(${persilBpn.kodeRt}), ''), '000')`
      )
      .orderBy(sql`1 ASC`, sql`2 ASC`);

    return NextResponse.json({
      kode_wilayah: kodeWilayah,
      wilayah: wilayah || null,
      rtrw,
    });
  } catch (error) {
    console.error('[GET /api/wilayah/selected] Error:', error);
    return NextResponse.json(
      { message: 'Gagal memuat data wilayah terpilih.' },
      { status: 500 }
    );
  }
}
