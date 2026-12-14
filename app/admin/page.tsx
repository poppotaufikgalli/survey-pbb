import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/admin-auth';
import AdminDashboardClient from '@/components/AdminDashboardClient';

export const instant = false

export default async function AdminPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect('/admin/login');
  }

  return (
    <AdminDashboardClient
      user={{
        id: session.id,
        username: session.username,
        nama_lengkap: session.nama_lengkap,
        role: session.role,
        kode_wilayah: session.kode_wilayah,
        kode_rw: session.kode_rw ?? null,
        kode_rt: session.kode_rt ?? null,
      }}
    />
  );
}
