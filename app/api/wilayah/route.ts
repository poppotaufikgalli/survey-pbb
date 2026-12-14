import { NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';

export async function GET() {
    try {
        const pool = getDbPool();

        const result = await pool.query<{
            kode_wilayah: string;
            kode_kecamatan: string;
            kode_kelurahan: string;
            nama_kecamatan: string;
            nama_kelurahan: string;
            bbox: [number, number, number, number] | null;
        }>(
            `
      SELECT
        kode_wilayah,
        kode_kecamatan,
        kode_kelurahan,
        nama_kecamatan,
        nama_kelurahan,
        CASE
          WHEN geom IS NOT NULL THEN ARRAY[
            ST_XMin(ST_Transform(geom, 4326)),
            ST_YMin(ST_Transform(geom, 4326)),
            ST_XMax(ST_Transform(geom, 4326)),
            ST_YMax(ST_Transform(geom, 4326))
          ]::float8[]
          ELSE NULL
        END AS bbox
      FROM wilayah_administrasi
      WHERE kode_wilayah IS NOT NULL
        AND TRIM(kode_wilayah) <> ''
      ORDER BY kode_wilayah ASC
      `
        );

        return NextResponse.json({
            items: result.rows,
        });
    } catch (error) {
        console.error('[GET /api/wilayah] Error:', error);
        return NextResponse.json(
            { message: 'Gagal memuat data wilayah administrasi.' },
            { status: 500 }
        );
    }
}