import { NextRequest, NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { pengajuanDataPbb, persilBpn } from '@/db/schema';
import { getAdminSession } from '@/lib/admin-auth';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }
  if (session.role === 'rt') {
    return NextResponse.json(
      { message: 'Hak akses RT tidak diizinkan menghapus data pengajuan.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ message: 'ID pengajuan tidak valid.' }, { status: 400 });
  }

  const pengajuanId = Number(id);
  const db = getDb();

  try {
    const deleted = await db.transaction(async (tx) => {
      const [row] = await tx
        .delete(pengajuanDataPbb)
        .where(eq(pengajuanDataPbb.id, pengajuanId))
        .returning({
          id: pengajuanDataPbb.id,
          persilId: pengajuanDataPbb.persilId,
        });

      if (!row) return null;

      if (row.persilId !== null) {
        const [rem] = await tx
          .select({ sisa: sql<number>`COUNT(*)::int` })
          .from(pengajuanDataPbb)
          .where(eq(pengajuanDataPbb.persilId, row.persilId));

        const sisa = rem?.sisa ?? 0;

        await tx
          .update(persilBpn)
          .set({
            jumlahPengajuan: sisa,
            statusPendataan:
              sisa === 0 ? 'belum_terdata' : persilBpn.statusPendataan,
            nopUtama: sisa === 0 ? null : persilBpn.nopUtama,
            updatedAt: sql`NOW()`,
          })
          .where(eq(persilBpn.id, row.persilId));
      }

      return row;
    });

    if (!deleted) {
      return NextResponse.json(
        { message: 'Data pengajuan tidak ditemukan.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Data pengajuan #${pengajuanId} berhasil dihapus.`,
      id: pengajuanId,
      persil_id: deleted.persilId,
    });
  } catch (error) {
    console.error('[DELETE /api/admin/hapus/pengajuan/[id]] Error:', error);
    return NextResponse.json(
      { message: 'Gagal menghapus data pengajuan.' },
      { status: 500 }
    );
  }
}
