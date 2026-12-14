import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { adminUsers } from '@/db/schema';
import { getAdminSession, hashPassword, isAdminRole } from '@/lib/admin-auth';

const patchUserSchema = z.object({
  aktif: z.boolean().optional(),
  password: z.string().min(6).max(100).optional(),
  kode_rw: z.string().trim().optional(),
  kode_rt: z.string().trim().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }
  if (!isAdminRole(session.role)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ message: 'ID user tidak valid.' }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = patchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { message: parsed.error.issues[0]?.message || 'Input tidak valid.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = getDb();
    const [updated] = await db
      .update(adminUsers)
      .set({
        ...(typeof d.aktif === 'boolean' ? { aktif: d.aktif } : {}),
        ...(d.password ? { passwordHash: hashPassword(d.password) } : {}),
        ...(d.kode_rw ? { kodeRw: d.kode_rw.padStart(3, '0') } : {}),
        ...(d.kode_rt ? { kodeRt: d.kode_rt.padStart(3, '0') } : {}),
        updatedAt: sql`NOW()`,
      })
      .where(eq(adminUsers.id, Number(id)))
      .returning({ id: adminUsers.id, aktif: adminUsers.aktif });

    if (!updated) {
      return NextResponse.json({ message: 'User tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, user: updated });
  } catch (error) {
    console.error('[PATCH /api/admin/users/[id]] Error:', error);
    return NextResponse.json({ message: 'Gagal memperbarui user.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }
  if (!isAdminRole(session.role)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ message: 'ID user tidak valid.' }, { status: 400 });
  }

  if (Number(id) === session.id) {
    return NextResponse.json(
      { message: 'Tidak dapat menghapus akun yang sedang digunakan.' },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(adminUsers)
      .where(eq(adminUsers.id, Number(id)))
      .returning({ id: adminUsers.id });

    if (!deleted) {
      return NextResponse.json({ message: 'User tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[DELETE /api/admin/users/[id]] Error:', error);
    return NextResponse.json({ message: 'Gagal menghapus user.' }, { status: 500 });
  }
}
