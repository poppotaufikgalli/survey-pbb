import { redirect } from 'next/navigation';
import { getAdminSession } from '@/lib/admin-auth';
import AdminLoginClient from '@/components/AdminLoginClient';

export const instant = false

export default async function AdminLoginPage() {
  const session = await getAdminSession();
  if (session) {
    redirect('/admin');
  }
  return <AdminLoginClient />;
}
