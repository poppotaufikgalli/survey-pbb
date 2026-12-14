import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { adminUsers } from '@/db/schema';
import { ADMIN_COOKIE_NAME, signAdminToken, verifyPassword } from '@/lib/admin-auth';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username wajib diisi.'),
  password: z.string().min(1, 'Password wajib diisi.'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { message: parsed.error.issues[0]?.message || 'Input login tidak valid.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const [user] = await db
      .select({
        id: adminUsers.id,
        username: adminUsers.username,
        passwordHash: adminUsers.passwordHash,
        namaLengkap: adminUsers.namaLengkap,
        role: adminUsers.role,
        kodeWilayah: adminUsers.kodeWilayah,
        kodeRw: adminUsers.kodeRw,
        kodeRt: adminUsers.kodeRt,
        aktif: adminUsers.aktif,
      })
      .from(adminUsers)
      .where(eq(adminUsers.username, parsed.data.username))
      .limit(1);

    if (!user || !user.aktif || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { message: 'Username atau password salah.' },
        { status: 401 }
      );
    }

    const token = signAdminToken({
      id: user.id,
      username: user.username,
      nama_lengkap: user.namaLengkap,
      role: user.role,
      kode_wilayah: user.kodeWilayah,
      kode_rw: user.kodeRw ?? null,
      kode_rt: user.kodeRt ?? null,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        nama_lengkap: user.namaLengkap,
        role: user.role,
        kode_wilayah: user.kodeWilayah,
        kode_rw: user.kodeRw ?? null,
        kode_rt: user.kodeRt ?? null,
      },
    });

    response.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch (error) {
    console.error('[POST /api/admin/login] Error:', error);
    return NextResponse.json({ message: 'Gagal memproses login.' }, { status: 500 });
  }
}
