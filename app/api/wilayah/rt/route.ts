import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';

export async function GET(req: NextRequest) {
    try {
        const kodeWilayah = (new URL(req.url).searchParams.get('kode_wilayah') || '').trim();
        if (!kodeWilayah) {
            return NextResponse.json({ message: 'kode_wilayah wajib diisi.' }, { status: 400 });
        }

        const pool = getDbPool();
        const res = await pool.query<{
            kode_rw: string | null;
            kode_rt: string | null;
            jumlah_persil: string;
        }>(
            `
      SELECT
        NULLIF(LPAD(REGEXP_REPLACE(COALESCE(kode_rw, ''), '\\D', '', 'g'), 3, '0'), '000') AS kode_rw,
        NULLIF(LPAD(REGEXP_REPLACE(COALESCE(kode_rt, ''), '\\D', '', 'g'), 3, '0'), '000') AS kode_rt,
        COUNT(*)::text AS jumlah_persil
      FROM public.persil_bpn
      WHERE kode_wilayah = $1
        AND geom IS NOT NULL
      GROUP BY 1, 2
      ORDER BY 1 ASC NULLS LAST, 2 ASC NULLS LAST
      `,
            [kodeWilayah]
        );

        return NextResponse.json({
            items: res.rows.map((r) => ({
                rw: r.kode_rw ?? '',
                rt: r.kode_rt ?? '',
                jumlah_persil: Number(r.jumlah_persil),
            })),
        });
    } catch (error) {
        console.error('[GET /api/wilayah/rt] Error:', error);
        return NextResponse.json({ message: 'Gagal memuat daftar RW/RT.' }, { status: 500 });
    }
}