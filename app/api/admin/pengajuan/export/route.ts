import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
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

    const rows = await db
      .select({
        id: pengajuanDataPbb.id,
        kode_rw: pengajuanDataPbb.kodeRw,
        kode_rt: pengajuanDataPbb.kodeRt,
        nop_input: sql<string>`TRIM(${pengajuanDataPbb.nopInput})`,
        nomor_nib: pengajuanDataPbb.nomorNib,
        nama_pemilik: pengajuanDataPbb.namaPemilik,
        nik_masked: pengajuanDataPbb.nikMasked,
        nama_pemilik_objek_pajak: pengajuanDataPbb.namaPemilikObjekPajak,
        alamat: pengajuanDataPbb.alamat,
        nama_kelurahan: pengajuanDataPbb.namaKelurahan,
        nama_kecamatan: pengajuanDataPbb.namaKecamatan,
        nomor_wa: sql<string>`COALESCE(${pengajuanDataPbb.nomorWa}, ${pengajuanDataPbb.nomorTelp})`,
        lat: sql<number | null>`CASE WHEN ${pengajuanDataPbb.lokasiObjek} IS NOT NULL THEN ST_Y(${pengajuanDataPbb.lokasiObjek}) ELSE NULL END`,
        lng: sql<number | null>`CASE WHEN ${pengajuanDataPbb.lokasiObjek} IS NOT NULL THEN ST_X(${pengajuanDataPbb.lokasiObjek}) ELSE NULL END`,
        status_verifikasi: pengajuanDataPbb.statusVerifikasi,
        catatan_verifikator: pengajuanDataPbb.catatanVerifikator,
        created_at: pengajuanDataPbb.createdAt,
        updated_at: pengajuanDataPbb.updatedAt,
      })
      .from(pengajuanDataPbb)
      .where(and(...conditions))
      .orderBy(...orderCols);

    const sheetRows = rows.map((r, idx) => ({
      No: idx + 1,
      'ID Pengajuan': r.id,
      RW: r.kode_rw || '-',
      RT: r.kode_rt || '-',
      NOP: r.nop_input,
      NIB: r.nomor_nib || '-',
      'Nama Wajib Pajak': r.nama_pemilik,
      NIK: r.nik_masked,
      'Nama Pemilik Objek': r.nama_pemilik_objek_pajak || '-',
      Alamat: r.alamat || '-',
      Kelurahan: r.nama_kelurahan || '-',
      Kecamatan: r.nama_kecamatan || '-',
      'Nomor WA': r.nomor_wa || '-',
      Latitude: r.lat ?? '',
      Longitude: r.lng ?? '',
      'Status Verifikasi': r.status_verifikasi,
      'Catatan Verifikator': r.catatan_verifikator || '-',
      'Tanggal Dibuat': r.created_at,
      'Tanggal Diperbarui': r.updated_at,
    }));

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(
      sheetRows.length > 0
        ? sheetRows
        : [{ Info: 'Belum ada data pengajuan yang sesuai filter.' }]
    );
    worksheet['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 6 },
      { wch: 6 },
      { wch: 22 },
      { wch: 14 },
      { wch: 24 },
      { wch: 18 },
      { wch: 24 },
      { wch: 32 },
      { wch: 18 },
      { wch: 20 },
      { wch: 16 },
      { wch: 12 },
      { wch: 12 },
      { wch: 20 },
      { wch: 26 },
      { wch: 24 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pengajuan PBB');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const scopeSuffix = rw || rt ? `_RW${rw || 'ALL'}_RT${rt || 'ALL'}` : '';
    const filename = `data_pengajuan_pbb_${kodeWilayah}${scopeSuffix}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error('[GET /api/admin/pengajuan/export] Error:', error);
    return NextResponse.json(
      { message: 'Gagal mengekspor data ke Excel.' },
      { status: 500 }
    );
  }
}
