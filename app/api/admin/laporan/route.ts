import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { and, desc, eq, ilike, isNull, or, SQL } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { userLaporan } from '@/db/schema';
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
    const q = searchParams.get('q')?.trim() || '';
    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();

    const conditions: SQL[] = [
      or(
        eq(userLaporan.kodeWilayah, kodeWilayah),
        isNull(userLaporan.kodeWilayah)
      )!,
    ];

    if (rw) conditions.push(eq(userLaporan.rw, rw.padStart(3, '0')));
    if (rt) conditions.push(eq(userLaporan.rt, rt.padStart(3, '0')));
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(userLaporan.namaPelapor, pattern),
          ilike(userLaporan.nomorTelpPelapor, pattern),
          ilike(userLaporan.catatan, pattern)
        )!
      );
    }

    const items = await db
      .select({
        id: userLaporan.id,
        persil_id: userLaporan.persilId,
        lat: userLaporan.lat,
        lng: userLaporan.lng,
        rt: userLaporan.rt,
        rw: userLaporan.rw,
        kelurahan: userLaporan.kelurahan,
        kode_wilayah: userLaporan.kodeWilayah,
        nama_pelapor: userLaporan.namaPelapor,
        nomor_telp_pelapor: userLaporan.nomorTelpPelapor,
        catatan: userLaporan.catatan,
        jenis_laporan: userLaporan.jenisLaporan,
        status_laporan: userLaporan.statusLaporan,
        created_at: userLaporan.createdAt,
      })
      .from(userLaporan)
      .where(and(...conditions))
      .orderBy(desc(userLaporan.createdAt))
      .limit(300);

    return NextResponse.json({ items });
  } catch (error) {
    console.error('[GET /api/admin/laporan] Error:', error);
    return NextResponse.json(
      { message: 'Gagal memuat daftar laporan user.' },
      { status: 500 }
    );
  }
}

const patchSchema = z.object({
  id: z.number().int().positive(),
  status_laporan: z.enum(['baru', 'diproses', 'selesai']),
});

export async function PATCH(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ message: 'Input status tidak valid.' }, { status: 400 });
    }

    const db = getDb();
    if (session.role === 'rt') {
      const [existing] = await db
        .select({ rw: userLaporan.rw, rt: userLaporan.rt })
        .from(userLaporan)
        .where(eq(userLaporan.id, parsed.data.id))
        .limit(1);

      if (!existing) {
        return NextResponse.json({ message: 'Laporan tidak ditemukan.' }, { status: 404 });
      }
      if (
        existing.rw !== session.kode_rw?.padStart(3, '0') ||
        existing.rt !== session.kode_rt?.padStart(3, '0')
      ) {
        return NextResponse.json({ message: 'Akses ditolak.' }, { status: 403 });
      }
    }

    const [updated] = await db
      .update(userLaporan)
      .set({ statusLaporan: parsed.data.status_laporan })
      .where(eq(userLaporan.id, parsed.data.id))
      .returning({ id: userLaporan.id, status_laporan: userLaporan.statusLaporan });

    if (!updated) {
      return NextResponse.json({ message: 'Laporan tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, item: updated });
  } catch (error) {
    console.error('[PATCH /api/admin/laporan] Error:', error);
    return NextResponse.json(
      { message: 'Gagal memperbarui status laporan.' },
      { status: 500 }
    );
  }
}
