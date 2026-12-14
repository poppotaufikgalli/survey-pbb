import { NextRequest, NextResponse } from 'next/server';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { pengajuanDataPbb } from '@/db/schema';
import { getAdminSession } from '@/lib/admin-auth';

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const isRt = session.role === 'rt';
    const rw = isRt
      ? session.kode_rw?.padStart(3, '0') || ''
      : searchParams.get('rw')?.trim() || '';
    const rt = isRt
      ? session.kode_rt?.padStart(3, '0') || ''
      : searchParams.get('rt')?.trim() || '';
    const search = searchParams.get('q')?.trim() || '';
    const sortBy = searchParams.get('sort') || 'rw_rt';
    const isDesc = searchParams.get('order') === 'desc';
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();

    const conditions = [
      or(
        eq(pengajuanDataPbb.kodeWilayah, kodeWilayah),
        isNull(pengajuanDataPbb.kodeWilayah)
      ),
    ];

    if (rw) {
      conditions.push(eq(pengajuanDataPbb.kodeRw, rw.padStart(3, '0')));
    }
    if (rt) {
      conditions.push(eq(pengajuanDataPbb.kodeRt, rt.padStart(3, '0')));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(pengajuanDataPbb.nopInput, pattern),
          ilike(pengajuanDataPbb.namaPemilik, pattern),
          ilike(sql`COALESCE(${pengajuanDataPbb.namaPemilikObjekPajak}, '')`, pattern),
          ilike(sql`COALESCE(${pengajuanDataPbb.nomorNib}, '')`, pattern),
          ilike(sql`COALESCE(${pengajuanDataPbb.alamat}, '')`, pattern)
        )!
      );
    }

    const dir = isDesc ? desc : asc;
    const orderCols =
      sortBy === 'created_at'
        ? [dir(pengajuanDataPbb.createdAt)]
        : sortBy === 'nama_pemilik'
          ? [dir(pengajuanDataPbb.namaPemilik), asc(pengajuanDataPbb.kodeRw), asc(pengajuanDataPbb.kodeRt)]
          : [dir(pengajuanDataPbb.kodeRw), dir(pengajuanDataPbb.kodeRt), desc(pengajuanDataPbb.createdAt)];

    const items = await db
      .select({
        id: pengajuanDataPbb.id,
        persil_id: pengajuanDataPbb.persilId,
        nop_input: sql<string>`TRIM(${pengajuanDataPbb.nopInput})`,
        nomor_nib: pengajuanDataPbb.nomorNib,
        nama_pemilik: pengajuanDataPbb.namaPemilik,
        nama_pemilik_objek_pajak: pengajuanDataPbb.namaPemilikObjekPajak,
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
        jarak_ke_persil_m: sql<number | null>`${pengajuanDataPbb.jarakKePersilM}::float8`,
        device_info: pengajuanDataPbb.deviceInfo,
        created_at: pengajuanDataPbb.createdAt,
        updated_at: pengajuanDataPbb.updatedAt,
      })
      .from(pengajuanDataPbb)
      .where(and(...conditions))
      .orderBy(...orderCols)
      .limit(300);

    return NextResponse.json({ items });
  } catch (error) {
    console.error('[GET /api/admin/pengajuan] Error:', error);
    return NextResponse.json({ message: 'Gagal memuat daftar pengajuan.' }, { status: 500 });
  }
}
