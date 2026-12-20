import { NextRequest, NextResponse } from 'next/server';
import { Pool } from 'pg';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const idsParam = req.nextUrl.searchParams.get('ids') ?? '';
    const ids = idsParam
        .split(',')
        .map((v) => Number(v.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
        .slice(0, 100);

    if (ids.length === 0) {
        return NextResponse.json(
            { type: 'FeatureCollection', features: [] },
            { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
        );
    }

    const sql = `
    SELECT jsonb_build_object(
      'type', 'FeatureCollection',
      'features', COALESCE(jsonb_agg(
        jsonb_build_object(
          'type', 'Feature',
          'id', p.id,
          'geometry', ST_AsGeoJSON(ST_Transform(p.geom_3857, 4326))::jsonb,
          'properties', jsonb_build_object(
            'persil_id', p.id,
            'status_pendataan', p.status_pendataan,
            'nop_utama', p.nop_utama,
            'kode_rt', p.kode_rt,
            'kode_rw', p.kode_rw
          )
        )
      ), '[]'::jsonb)
    ) AS geojson
    FROM persil_bpn p
    WHERE p.id = ANY($1::bigint[])
  `;

    try {
        const { rows } = await pool.query(sql, [ids]);
        const geojson = rows[0]?.geojson ?? { type: 'FeatureCollection', features: [] };

        return NextResponse.json(geojson, {
            headers: {
                'Cache-Control': 'no-store, no-cache, must-revalidate',
                Pragma: 'no-cache',
            },
        });
    } catch (err) {
        console.error('Overlay persil error:', err);
        return NextResponse.json({ error: 'Gagal memuat overlay persil' }, { status: 500 });
    }
}