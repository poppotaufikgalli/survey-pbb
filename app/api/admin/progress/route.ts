import { NextResponse } from 'next/server';
import { and, eq, isNull, or, sql, SQL } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { pengajuanDataPbb, persilBpn, wilayahAdministrasi } from '@/db/schema';
import { getAdminSession } from '@/lib/admin-auth';

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = getDb();
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();
    const isRt = session.role === 'rt';
    const rtRw = session.kode_rw?.padStart(3, '0') || '';
    const rtCode = session.kode_rt?.padStart(3, '0') || '';

    const [wilayah] = await db
      .select({
        kode_wilayah: wilayahAdministrasi.kodeWilayah,
        nama_kecamatan: wilayahAdministrasi.namaKecamatan,
        nama_kelurahan: wilayahAdministrasi.namaKelurahan,
      })
      .from(wilayahAdministrasi)
      .where(eq(wilayahAdministrasi.kodeWilayah, kodeWilayah))
      .limit(1);

    const persilConds: SQL[] = [eq(persilBpn.kodeWilayah, kodeWilayah)];
    if (isRt && rtRw && rtCode) {
      persilConds.push(eq(persilBpn.kodeRw, rtRw), eq(persilBpn.kodeRt, rtCode));
    }

    const [summary] = await db
      .select({
        total_bidang: sql<number>`COUNT(*)::int`,
        sudah_diisi: sql<number>`COUNT(*) FILTER (WHERE ${persilBpn.statusPendataan} <> 'belum_terdata' OR ${persilBpn.jumlahPengajuan} > 0)::int`,
        belum_diisi: sql<number>`COUNT(*) FILTER (WHERE ${persilBpn.statusPendataan} = 'belum_terdata' AND ${persilBpn.jumlahPengajuan} = 0)::int`,
        persentase: sql<number>`COALESCE(ROUND((COUNT(*) FILTER (WHERE ${persilBpn.statusPendataan} <> 'belum_terdata' OR ${persilBpn.jumlahPengajuan} > 0) * 100.0) / NULLIF(COUNT(*), 0), 2)::float8, 0)`,
      })
      .from(persilBpn)
      .where(and(...persilConds));

    const perRt = await db
      .select({
        kode_rw: sql<string>`COALESCE(NULLIF(TRIM(${persilBpn.kodeRw}), ''), '000')`,
        kode_rt: sql<string>`COALESCE(NULLIF(TRIM(${persilBpn.kodeRt}), ''), '000')`,
        total_bidang: sql<number>`COUNT(*)::int`,
        sudah_diisi: sql<number>`COUNT(*) FILTER (WHERE ${persilBpn.statusPendataan} <> 'belum_terdata' OR ${persilBpn.jumlahPengajuan} > 0)::int`,
        belum_diisi: sql<number>`COUNT(*) FILTER (WHERE ${persilBpn.statusPendataan} = 'belum_terdata' AND ${persilBpn.jumlahPengajuan} = 0)::int`,
        persentase: sql<number>`COALESCE(ROUND((COUNT(*) FILTER (WHERE ${persilBpn.statusPendataan} <> 'belum_terdata' OR ${persilBpn.jumlahPengajuan} > 0) * 100.0) / NULLIF(COUNT(*), 0), 2)::float8, 0)`,
      })
      .from(persilBpn)
      .where(and(...persilConds))
      .groupBy(
        sql`COALESCE(NULLIF(TRIM(${persilBpn.kodeRw}), ''), '000')`,
        sql`COALESCE(NULLIF(TRIM(${persilBpn.kodeRt}), ''), '000')`
      )
      .orderBy(sql`1 ASC`, sql`2 ASC`);

    const pengajuanConds: SQL[] = [
      or(
        eq(pengajuanDataPbb.kodeWilayah, kodeWilayah),
        isNull(pengajuanDataPbb.kodeWilayah)
      )!,
    ];
    if (isRt && rtRw && rtCode) {
      pengajuanConds.push(
        eq(pengajuanDataPbb.kodeRw, rtRw),
        eq(pengajuanDataPbb.kodeRt, rtCode)
      );
    }

    const [pengajuanAgg] = await db
      .select({ total_pengajuan: sql<number>`COUNT(*)::int` })
      .from(pengajuanDataPbb)
      .where(and(...pengajuanConds));

    return NextResponse.json({
      kode_wilayah: kodeWilayah,
      wilayah: wilayah || null,
      summary: {
        ...(summary || {
          total_bidang: 0,
          sudah_diisi: 0,
          belum_diisi: 0,
          persentase: 0,
        }),
        total_pengajuan: pengajuanAgg?.total_pengajuan || 0,
      },
      per_rt: perRt,
    });
  } catch (error) {
    console.error('[GET /api/admin/progress] Error:', error);
    return NextResponse.json({ message: 'Gagal memuat progres bidang.' }, { status: 500 });
  }
}
