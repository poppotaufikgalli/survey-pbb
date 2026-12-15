import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, isNotNull, or, sql, SQL } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { pengajuanDataPbb, persilBpn } from '@/db/schema';

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const latStr = searchParams.get('lat');
    const lngStr = searchParams.get('lng');
    const nib = searchParams.get('nib')?.trim() || '';
    const rw = searchParams.get('rw')?.trim() || '';
    const rt = searchParams.get('rt')?.trim() || '';
    const mode = searchParams.get('mode') || 'check';
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();

    if (mode === 'geojson') {
      const geoConditions: SQL[] = [
        eq(persilBpn.kodeWilayah, kodeWilayah),
        isNotNull(persilBpn.geom),
      ];
      if (rw) geoConditions.push(eq(persilBpn.kodeRw, rw));
      if (rt) geoConditions.push(eq(persilBpn.kodeRt, rt));

      const rows = await db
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
        .where(and(...geoConditions))
        .limit(1200);

      return NextResponse.json({
        type: 'FeatureCollection',
        features: rows.map((r) => ({
          type: 'Feature',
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
          },
        })),
      });
    }

    const lat = latStr !== null && latStr !== '' ? Number(latStr) : null;
    const lng = lngStr !== null && lngStr !== '' ? Number(lngStr) : null;
    const hasCoords =
      lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);

    if (!hasCoords && !nib) {
      return NextResponse.json(
        { message: 'Berikan parameter koordinat (lat, lng) atau nomor NIB untuk pengecekan.' },
        { status: 400 }
      );
    }

    const persilSelect = {
      persil_id: persilBpn.id,
      nib_bpn: persilBpn.nibBpn,
      nop_utama: persilBpn.nopUtama,
      kode_rw: persilBpn.kodeRw,
      kode_rt: persilBpn.kodeRt,
      luas_bpn_m2: sql<number | null>`${persilBpn.luasBpnM2}::float8`,
      status_pendataan: persilBpn.statusPendataan,
      jumlah_pengajuan: persilBpn.jumlahPengajuan,
    };

    let matchedPersil = null;
    if (hasCoords) {
      const [byLoc] = await db
        .select(persilSelect)
        .from(persilBpn)
        .where(
          sql`${persilBpn.kodeWilayah} = ${kodeWilayah} AND ${persilBpn.geom} IS NOT NULL AND ST_Contains(ST_Transform(${persilBpn.geom}, 4326), ST_SetSRID(ST_Point(${lng}, ${lat}), 4326))`
        )
        .limit(1);
      matchedPersil = byLoc || null;
    }

    // if (!matchedPersil && nib) {
    //   const [byNib] = await db
    //     .select(persilSelect)
    //     .from(persilBpn)
    //     .where(
    //       sql`${persilBpn.kodeWilayah} = ${kodeWilayah} AND LOWER(TRIM(${persilBpn.nibBpn})) = LOWER(TRIM(${nib}))`
    //     )
    //     .limit(1);
    //   matchedPersil = byNib || null;
    // }

    const checkConditions: SQL[] = [];
    if (matchedPersil) {
      checkConditions.push(eq(pengajuanDataPbb.persilId, matchedPersil.persil_id));
    }
    if (nib) {
      checkConditions.push(
        sql`LOWER(TRIM(${pengajuanDataPbb.nomorNib})) = LOWER(TRIM(${nib}))`
      );
    }
    if (hasCoords) {
      checkConditions.push(
        sql`(${pengajuanDataPbb.lokasiObjek} IS NOT NULL AND ST_DWithin(${pengajuanDataPbb.lokasiObjek}::geography, ST_SetSRID(ST_Point(${lng}, ${lat}), 4326)::geography, 15))`
      );
    }

    const existingSubmissions =
      checkConditions.length > 0
        ? await db
          .select({
            id: pengajuanDataPbb.id,
            nop_input: sql<string>`TRIM(${pengajuanDataPbb.nopInput})`,
            nama_pemilik: pengajuanDataPbb.namaPemilik,
            nomor_nib: pengajuanDataPbb.nomorNib,
            status_verifikasi: pengajuanDataPbb.statusVerifikasi,
            created_at: pengajuanDataPbb.createdAt,
          })
          .from(pengajuanDataPbb)
          .where(or(...checkConditions))
          .orderBy(desc(pengajuanDataPbb.createdAt))
          .limit(5)
        : [];

    const alreadyFilled =
      existingSubmissions.length > 0 ||
      (matchedPersil !== null &&
        (matchedPersil.jumlah_pengajuan > 0 ||
          matchedPersil.status_pendataan !== 'belum_terdata'));

    return NextResponse.json({
      found_persil: matchedPersil !== null,
      already_filled: alreadyFilled,
      persil: matchedPersil,
      existing_submissions: existingSubmissions,
    });
  } catch (error) {
    console.error('[GET /api/persil/lookup] Error:', error);
    return NextResponse.json(
      { message: 'Gagal memeriksa data bidang persil.' },
      { status: 500 }
    );
  }
}
