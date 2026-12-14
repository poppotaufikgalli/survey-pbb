import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { adminUsers } from '@/db/schema';
import { getAdminSession, hashPassword, isAdminRole } from '@/lib/admin-auth';

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username minimal 3 karakter.')
    .max(60)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username hanya boleh huruf, angka, titik, atau garis bawah.'),
  password: z.string().min(6, 'Password minimal 6 karakter.').max(100),
  nama_lengkap: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(120),
  role: z.enum(['rt', 'admin']),
  kode_rw: z.string().trim().optional().default(''),
  kode_rt: z.string().trim().optional().default(''),
});

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }
  if (!isAdminRole(session.role)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  try {
    const db = getDb();
    const users = await db
      .select({
        id: adminUsers.id,
        username: adminUsers.username,
        nama_lengkap: adminUsers.namaLengkap,
        role: adminUsers.role,
        kode_wilayah: adminUsers.kodeWilayah,
        kode_rw: adminUsers.kodeRw,
        kode_rt: adminUsers.kodeRt,
        aktif: adminUsers.aktif,
        created_at: adminUsers.createdAt,
      })
      .from(adminUsers)
      .orderBy(asc(adminUsers.role), asc(adminUsers.kodeRw), asc(adminUsers.kodeRt), asc(adminUsers.username));

    return NextResponse.json({ items: users });
  } catch (error) {
    console.error('[GET /api/admin/users] Error:', error);
    return NextResponse.json({ message: 'Gagal memuat daftar user.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }
  if (!isAdminRole(session.role)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { message: parsed.error.issues[0]?.message || 'Input user tidak valid.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.role === 'rt' && (!/^\d{1,3}$/.test(d.kode_rw) || !/^\d{1,3}$/.test(d.kode_rt))) {
      return NextResponse.json(
        { message: 'User dengan role RT wajib mengisi Kode RW dan Kode RT (1-3 digit).' },
        { status: 400 }
      );
    }

    const db = getDb();
    const [existing] = await db
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(eq(adminUsers.username, d.username))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { message: 'Username sudah terdaftar. Gunakan username lain.' },
        { status: 409 }
      );
    }

    const kodeWilayah = (process.env.WILAYAH_SELECTED || '010004').trim();
    const [created] = await db
      .insert(adminUsers)
      .values({
        username: d.username,
        passwordHash: hashPassword(d.password),
        namaLengkap: d.nama_lengkap,
        role: d.role,
        kodeWilayah,
        kodeRw: d.role === 'rt' ? d.kode_rw.padStart(3, '0') : null,
        kodeRt: d.role === 'rt' ? d.kode_rt.padStart(3, '0') : null,
        aktif: true,
      })
      .returning({
        id: adminUsers.id,
        username: adminUsers.username,
        nama_lengkap: adminUsers.namaLengkap,
        role: adminUsers.role,
        kode_rw: adminUsers.kodeRw,
        kode_rt: adminUsers.kodeRt,
        aktif: adminUsers.aktif,
      });

    return NextResponse.json({ success: true, user: created }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/admin/users] Error:', error);
    return NextResponse.json({ message: 'Gagal membuat user baru.' }, { status: 500 });
  }
}
