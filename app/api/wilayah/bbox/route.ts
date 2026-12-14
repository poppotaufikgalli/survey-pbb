import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';

function normalizeSegment(val: string | undefined): string {
    if (!val || val === '-' || val.toLowerCase() === 'all') return '';
    const digits = val.replace(/\D/g, '');
    return digits ? digits.padStart(3, '0') : val.trim();
}

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const kodeWilayah = (searchParams.get('kode_wilayah') || '').trim();
        const rw = normalizeSegment(searchParams.get('rw') ?? undefined);
        const rt = normalizeSegment(searchParams.get('rt') ?? undefined);

        if (!kodeWilayah) {
            return NextResponse.json(
                { message: 'Parameter kode_wilayah wajib diisi.' },
                { status: 400 }
            );
        }

        const conditions: string[] = [
            'kode_wilayah = $1',
            'geom IS NOT NULL',
        ];
        const params: string[] = [kodeWilayah];

        if (rw) {
            params.push(rw);
            conditions.push(`LPAD(REGEXP_REPLACE(COALESCE(kode_rw, ''), '\\D', '', 'g'), 3, '0') = $${params.length}`);
        }

        if (rt) {
            params.push(rt);
            conditions.push(`LPAD(REGEXP_REPLACE(COALESCE(kode_rt, ''), '\\D', '', 'g'), 3, '0') = $${params.length}`);
        }

        const pool = getDbPool();
        const result = await pool.query<{
            total_persil: string;
            bbox: [number, number, number, number] | null;
        }>(
            `
      SELECT
        COUNT(*)::text AS total_persil,
        CASE
          WHEN COUNT(*) > 0 THEN ARRAY[
            ST_XMin(ST_Extent(ST_Transform(geom, 4326))),
            ST_YMin(ST_Extent(ST_Transform(geom, 4326))),
            ST_XMax(ST_Extent(ST_Transform(geom, 4326))),
            ST_YMax(ST_Extent(ST_Transform(geom, 4326)))
          ]::float8[]
          ELSE NULL
        END AS bbox
      FROM public.persil_bpn
      WHERE ${conditions.join(' AND ')}
      `,
            params
        );

        const row = result.rows[0];
        return NextResponse.json({
            kode_wilayah: kodeWilayah,
            rw: rw || null,
            rt: rt || null,
            total_persil: Number(row?.total_persil ?? 0),
            bbox: row?.bbox ?? null,
        });
    } catch (error) {
        console.error('[GET /api/wilayah/bbox] Error:', error);
        return NextResponse.json(
            { message: 'Gagal menghitung batas wilayah persil.' },
            { status: 500 }
        );
    }
}