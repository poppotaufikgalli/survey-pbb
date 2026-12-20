import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { userLaporan, wilayahAdministrasi } from '@/db/schema';

const laporanSchema = z.object({
  persil_id: z.number().int().positive().nullable().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  rt: z.string().trim().max(3).optional().default(''),
  rw: z.string().trim().max(3).optional().default(''),
  kelurahan: z.string().trim().max(120).optional().default(''),
  nama_pelapor: z.string().trim().min(2, 'Nama pelapor minimal 2 karakter.').max(150),
  nomor_telp_pelapor: z
    .string()
    .trim()
    .min(8, 'Nomor telepon pelapor minimal 8 digit.')
    .max(30),
  catatan: z.string().trim().min(3, 'Catatan laporan minimal 3 karakter.').max(1000),
  jenis_laporan: z.string().trim().max(40).optional().default('bidang_bermasalah'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = laporanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { message: parsed.error.issues[0]?.message || 'Data laporan tidak valid.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = getDb();
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();

    let kelurahanName = d.kelurahan;
    if (!kelurahanName) {
      const [wil] = await db
        .select({ namaKelurahan: wilayahAdministrasi.namaKelurahan })
        .from(wilayahAdministrasi)
        .where(eq(wilayahAdministrasi.kodeWilayah, kodeWilayah))
        .limit(1);
      kelurahanName = wil?.namaKelurahan || '';
    }

    const rtPad = d.rt ? d.rt.padStart(3, '0') : null;
    const rwPad = d.rw ? d.rw.padStart(3, '0') : null;

    const [inserted] = await db
      .insert(userLaporan)
      .values({
        persilId: d.persil_id ?? null,
        lat: d.lat,
        lng: d.lng,
        rt: rtPad,
        rw: rwPad,
        kelurahan: kelurahanName || null,
        kodeWilayah,
        namaPelapor: d.nama_pelapor,
        nomorTelpPelapor: d.nomor_telp_pelapor,
        catatan: d.catatan,
        jenisLaporan: d.jenis_laporan,
        statusLaporan: 'baru',
      })
      .returning({
        id: userLaporan.id,
        createdAt: userLaporan.createdAt,
      });

    return NextResponse.json(
      {
        success: true,
        message: 'Laporan Anda berhasil dikirim dan akan segera ditindaklanjuti.',
        id: inserted.id,
        created_at: inserted.createdAt,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[POST /api/laporan] Error:', error);
    return NextResponse.json(
      { message: 'Gagal menyimpan laporan ke database.' },
      { status: 500 }
    );
  }
}
