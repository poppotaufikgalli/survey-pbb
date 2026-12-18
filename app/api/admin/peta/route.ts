import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNotNull, isNull, or, sql, SQL } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { pengajuanDataPbb, persilBpn } from '@/db/schema';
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
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();

    const persilConds: SQL[] = [
      eq(persilBpn.kodeWilayah, kodeWilayah),
      isNotNull(persilBpn.geom),
    ];
    if (rw) persilConds.push(eq(persilBpn.kodeRw, rw.padStart(3, '0')));
    if (rt) persilConds.push(eq(persilBpn.kodeRt, rt.padStart(3, '0')));

    const persilRows = await db
      .select({
        id: persilBpn.id,
        nib_bpn: persilBpn.nibBpn,
        nop_utama: persilBpn.nopUtama,
        kode_rw: persilBpn.kodeRw,
        kode_rt: persilBpn.kodeRt,
        luas_bpn_m2: sql<number | null>`${persilBpn.luasBpnM2}::float8`,
        status_pendataan: persilBpn.statusPendataan,
        jumlah_pengajuan: persilBpn.jumlahPengajuan,
        geometry: sql<unknown>`ST_AsGeoJSON(ST_Transform(${persilBpn.geom}, 4326))::json`,
      })
      .from(persilBpn)
      .where(and(...persilConds))
      .limit(1500);

    const pointConds: SQL[] = [
      or(
        eq(pengajuanDataPbb.kodeWilayah, kodeWilayah),
        isNull(pengajuanDataPbb.kodeWilayah)
      )!,
      isNotNull(pengajuanDataPbb.lokasiObjek),
    ];
    if (rw) pointConds.push(eq(pengajuanDataPbb.kodeRw, rw.padStart(3, '0')));
    if (rt) pointConds.push(eq(pengajuanDataPbb.kodeRt, rt.padStart(3, '0')));

    const points = await db
      .select({
        id: pengajuanDataPbb.id,
        persil_id: pengajuanDataPbb.persilId,
        nop_input: sql<string>`TRIM(${pengajuanDataPbb.nopInput})`,
        nomor_nib: pengajuanDataPbb.nomorNib,
        nama_pemilik: pengajuanDataPbb.namaPemilik,
        kode_rw: pengajuanDataPbb.kodeRw,
        kode_rt: pengajuanDataPbb.kodeRt,
        status_verifikasi: pengajuanDataPbb.statusVerifikasi,
        lat: sql<number>`ST_Y(${pengajuanDataPbb.lokasiObjek})`,
        lng: sql<number>`ST_X(${pengajuanDataPbb.lokasiObjek})`,
      })
      .from(pengajuanDataPbb)
      .where(and(...pointConds))
      .orderBy(desc(pengajuanDataPbb.createdAt))
      .limit(1000);

    let sudahDiisi = 0;
    let belumDiisi = 0;
    const features = persilRows.map((r) => {
      const filled = r.jumlah_pengajuan > 0 || r.status_pendataan !== 'belum_terdata';
      if (filled) sudahDiisi += 1;
      else belumDiisi += 1;

      return {
        type: 'Feature' as const,
        id: r.id,
        geometry: r.geometry,
        properties: {
          persil_id: r.id,
          nib_bpn: r.nib_bpn,
          nop_utama: r.nop_utama,
          kode_rw: r.kode_rw,
          kode_rt: r.kode_rt,
          luas_bpn_m2: r.luas_bpn_m2,
          status_pendataan: r.status_pendataan,
          jumlah_pengajuan: r.jumlah_pengajuan,
          sudah_diisi: filled,
        },
      };
    });

    return NextResponse.json({
      summary: {
        total_bidang: persilRows.length,
        sudah_diisi: sudahDiisi,
        belum_diisi: belumDiisi,
        total_titik: points.length,
      },
      geojson: {
        type: 'FeatureCollection',
        features,
      },
      points,
    });
  } catch (error) {
    console.error('[GET /api/admin/peta] Error:', error);
    return NextResponse.json(
      { message: 'Gagal memuat data peta bidang.' },
      { status: 500 }
    );
  }
}
