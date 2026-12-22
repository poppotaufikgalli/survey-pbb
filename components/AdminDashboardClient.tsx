'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import LeafletMapPicker from '@/components/LeafletMapPicker';
import AdminMapView, { AdminMapPoint } from '@/components/AdminMapView';

interface AdminUser {
  id: number;
  username: string;
  nama_lengkap: string;
  role: string;
  kode_wilayah: string | null;
  kode_rw?: string | null;
  kode_rt?: string | null;
}

interface ManagedUserRow {
  id: number;
  username: string;
  nama_lengkap: string;
  role: string;
  kode_wilayah: string | null;
  kode_rw: string | null;
  kode_rt: string | null;
  aktif: boolean;
  created_at: string;
}

interface ProgressData {
  kode_wilayah: string;
  wilayah: {
    kode_wilayah: string;
    nama_kecamatan: string;
    nama_kelurahan: string;
  } | null;
  summary: {
    total_bidang: number;
    sudah_diisi: number;
    belum_diisi: number;
    persentase: number;
    total_pengajuan: number;
  };
  per_rt: Array<{
    kode_rw: string;
    kode_rt: string;
    total_bidang: number;
    sudah_diisi: number;
    belum_diisi: number;
    persentase: number;
  }>;
}

interface PengajuanRow {
  id: number;
  persil_id: number | null;
  nop_input: string;
  nomor_nib: string | null;
  nama_pemilik: string;
  nama_pemilik_objek_pajak: string | null;
  nik_masked: string;
  alamat: string | null;
  kode_wilayah: string | null;
  nama_kecamatan: string | null;
  nama_kelurahan: string | null;
  kode_rw: string | null;
  kode_rt: string | null;
  nomor_wa: string;
  status_verifikasi: string;
  catatan_verifikator: string | null;
  lat: number | null;
  lng: number | null;
  gps_lat: number | null;
  gps_lng: number | null;
  jarak_ke_persil_m: number | null;
  device_info: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

interface EditDetail extends PengajuanRow {
  nik: string;
}

interface LaporanRow {
  id: number;
  persil_id: number | null;
  lat: number;
  lng: number;
  rt: string | null;
  rw: string | null;
  kelurahan: string | null;
  kode_wilayah: string | null;
  nama_pelapor: string;
  nomor_telp_pelapor: string;
  catatan: string;
  jenis_laporan: string;
  status_laporan: 'baru' | 'diproses' | 'selesai';
  created_at: string;
}

export default function AdminDashboardClient({ user }: { user: AdminUser }) {
  const router = useRouter();
  const isRt = user.role === 'rt';
  const isAdmin = user.role === 'admin' || user.role === 'superadmin';

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'progress' | 'data' | 'peta' | 'laporan' | 'users'>('progress');

  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(true);

  const [items, setItems] = useState<PengajuanRow[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // Laporan User
  const [laporanList, setLaporanList] = useState<LaporanRow[]>([]);
  const [loadingLaporan, setLoadingLaporan] = useState(false);

  // Peta Bidang (Tab Peta)
  const [mapData, setMapData] = useState<{
    summary: {
      total_bidang: number;
      sudah_diisi: number;
      belum_diisi: number;
      total_titik: number;
    };
    geojson: GeoJSON.FeatureCollection | null;
    points: AdminMapPoint[];
  } | null>(null);
  const [loadingMap, setLoadingMap] = useState(false);
  const [tileVersion, setTileVersion] = useState<number>(0);

  // Manajemen User (khusus Admin)
  const [managedUsers, setManagedUsers] = useState<ManagedUserRow[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [newUser, setNewUser] = useState({
    username: '',
    password: '',
    nama_lengkap: '',
    role: 'rt' as 'rt' | 'admin',
    kode_rw: '',
    kode_rt: '',
  });
  const [userFeedback, setUserFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Filter & Sort berdasarkan RW dan RT
  const [filterRw, setFilterRw] = useState(isRt ? user.kode_rw || '' : '');
  const [filterRt, setFilterRt] = useState(isRt ? user.kode_rt || '' : '');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'rw_rt' | 'created_at' | 'nama_pemilik'>('rw_rt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Modal Cek & Edit
  const [editing, setEditing] = useState<EditDetail | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editFeedback, setEditFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadProgress = useCallback(async () => {
    setLoadingProgress(true);
    try {
      const res = await fetch('/api/admin/progress');
      if (res.status === 401) {
        router.push('/admin/login');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setProgress(data);
      }
    } catch (err) {
      console.error('Gagal memuat progres:', err);
    } finally {
      setLoadingProgress(false);
    }
  }, [router]);

  const loadItems = useCallback(async () => {
    setLoadingItems(true);
    try {
      const params = new URLSearchParams({
        sort: sortBy,
        order: sortOrder,
      });
      if (filterRw) params.set('rw', filterRw);
      if (filterRt) params.set('rt', filterRt);
      if (searchQuery) params.set('q', searchQuery);

      const res = await fetch(`/api/admin/pengajuan?${params.toString()}`);
      if (res.status === 401) {
        router.push('/admin/login');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
      }
    } catch (err) {
      console.error('Gagal memuat data pengajuan:', err);
    } finally {
      setLoadingItems(false);
    }
  }, [filterRw, filterRt, searchQuery, sortBy, sortOrder, router]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  useEffect(() => {
    if (activeTab === 'data') {
      loadItems();
    }
  }, [activeTab, loadItems]);

  const loadMapData = useCallback(async () => {
    setLoadingMap(true);
    try {
      const params = new URLSearchParams();
      if (filterRw) params.set('rw', filterRw);
      if (filterRt) params.set('rt', filterRt);
      const res = await fetch(`/api/admin/peta?${params.toString()}`);
      if (res.status === 401) {
        router.push('/admin/login');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setMapData(data);
      }
    } catch (err) {
      console.error('Gagal memuat peta bidang:', err);
    } finally {
      setLoadingMap(false);
    }
  }, [filterRw, filterRt, router]);

  useEffect(() => {
    if (activeTab === 'peta') {
      loadMapData();
    }
  }, [activeTab, loadMapData]);

  const loadLaporan = useCallback(async () => {
    setLoadingLaporan(true);
    try {
      const params = new URLSearchParams();
      if (filterRw) params.set('rw', filterRw);
      if (filterRt) params.set('rt', filterRt);
      if (searchQuery) params.set('q', searchQuery);
      const res = await fetch(`/api/admin/laporan?${params.toString()}`);
      if (res.status === 401) {
        router.push('/admin/login');
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setLaporanList(data.items || []);
      }
    } catch (err) {
      console.error('Gagal memuat laporan user:', err);
    } finally {
      setLoadingLaporan(false);
    }
  }, [filterRw, filterRt, searchQuery, router]);

  useEffect(() => {
    if (activeTab === 'laporan') {
      loadLaporan();
    }
  }, [activeTab, loadLaporan]);

  const updateLaporanStatus = async (
    id: number,
    status_laporan: 'baru' | 'diproses' | 'selesai'
  ) => {
    const res = await fetch('/api/admin/laporan', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status_laporan }),
    });
    if (res.ok) {
      loadLaporan();
    }
  };

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    try {
      const res = await fetch('/api/admin/users');
      if (res.ok) {
        const data = await res.json();
        setManagedUsers(data.items || []);
      }
    } catch (err) {
      console.error('Gagal memuat daftar user:', err);
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (activeTab === 'users' && isAdmin) {
      loadUsers();
    }
  }, [activeTab, isAdmin, loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFeedback(null);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser),
      });
      const data = await res.json();
      if (!res.ok) {
        setUserFeedback({ type: 'error', text: data?.message || 'Gagal membuat user.' });
        return;
      }
      setUserFeedback({
        type: 'success',
        text: `User @${data.user.username} berhasil ditambahkan.`,
      });
      setNewUser({
        username: '',
        password: '',
        nama_lengkap: '',
        role: 'rt',
        kode_rw: '',
        kode_rt: '',
      });
      loadUsers();
    } catch {
      setUserFeedback({ type: 'error', text: 'Gangguan jaringan saat menambah user.' });
    }
  };

  const toggleUserActive = async (u: ManagedUserRow) => {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aktif: !u.aktif }),
    });
    if (res.ok) loadUsers();
  };

  const deleteManagedUser = async (u: ManagedUserRow) => {
    if (!confirm(`Hapus user @${u.username}?`)) return;
    const res = await fetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
    if (res.ok) loadUsers();
  };

  const handleExportExcel = () => {
    const params = new URLSearchParams({ sort: sortBy, order: sortOrder });
    if (filterRw) params.set('rw', filterRw);
    if (filterRt) params.set('rt', filterRt);
    if (searchQuery) params.set('q', searchQuery);
    window.location.href = `/api/admin/pengajuan/export?${params.toString()}`;
  };

  const rwOptions = useMemo(() => {
    const set = new Set<string>();
    progress?.per_rt.forEach((r) => set.add(r.kode_rw));
    return Array.from(set).sort();
  }, [progress]);

  const rtOptions = useMemo(() => {
    const set = new Set<string>();
    progress?.per_rt
      .filter((r) => !filterRw || r.kode_rw === filterRw)
      .forEach((r) => set.add(r.kode_rt));
    return Array.from(set).sort();
  }, [progress, filterRw]);

  const openEditModal = async (id: number) => {
    setEditFeedback(null);
    setLoadingEdit(true);
    try {
      const res = await fetch(`/api/admin/pengajuan/${id}`);
      if (res.ok) {
        const data = await res.json();
        setEditing(data.item);
      }
    } catch (err) {
      console.error('Gagal memuat detail:', err);
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.lat === null || editing.lng === null) {
      setEditFeedback({
        type: 'error',
        text: 'Koordinat lokasi objek pajak wajib ditentukan pada peta.',
      });
      return;
    }

    setSavingEdit(true);
    setEditFeedback(null);
    try {
      const res = await fetch(`/api/admin/pengajuan/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nop_input: editing.nop_input,
          nomor_nib: editing.nomor_nib || '',
          nama_pemilik: editing.nama_pemilik,
          nama_pemilik_objek_pajak:
            editing.nama_pemilik_objek_pajak || editing.nama_pemilik,
          nik: editing.nik || '',
          alamat: editing.alamat || '-',
          kode_rw: editing.kode_rw || '001',
          kode_rt: editing.kode_rt || '001',
          nomor_wa: editing.nomor_wa,
          lat: editing.lat,
          lng: editing.lng,
          status_verifikasi: editing.status_verifikasi,
          catatan_verifikator: editing.catatan_verifikator || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditFeedback({
          type: 'error',
          text: data?.message || 'Gagal menyimpan perubahan.',
        });
      } else {
        setEditFeedback({
          type: 'success',
          text: 'Perubahan data & lokasi berhasil disimpan.',
        });
        loadItems();
        loadProgress();
        setTileVersion(Date.now());
        if (activeTab === 'peta') loadMapData();
      }
    } catch {
      setEditFeedback({
        type: 'error',
        text: 'Terjadi gangguan jaringan saat menyimpan.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const hapusData = async (id: number) => {
    if (!confirm('Apakah Anda yakin ingin menghapus data ini?')) return;
    try {
      const res = await fetch(`/api/admin/hapus/pengajuan/${id}`, {
        method: 'DELETE',
      });
      if (res.status === 401) {
        router.push('/admin/login');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        alert(data?.message || 'Gagal menghapus data pengajuan.');
        return;
      }
      await Promise.all([loadItems(), loadProgress()]);
      setTileVersion(Date.now());
      if (activeTab === 'peta') loadMapData();
    } catch {
      alert('Terjadi gangguan jaringan saat menghapus data.');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen flex bg-slate-100 text-slate-900">
      {/* Backdrop Mobile Sidebar */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}

      {/* Sidebar Admin Template */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-emerald-500 flex items-center justify-center text-white">
              <i className="fa-solid fa-layer-group" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight">
                {isRt ? 'Panel Ketua RT' : 'Admin WebGIS PBB'}
              </div>
              <div className="text-[11px] text-slate-400">
                {isRt
                  ? `RW ${user.kode_rw || '-'} / RT ${user.kode_rt || '-'}`
                  : `Wilayah ${progress?.kode_wilayah || user.kode_wilayah || '010004'}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <i className="fa-solid fa-xmark text-lg" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('progress');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${activeTab === 'progress'
              ? 'bg-emerald-600 text-white shadow'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
          >
            <i className="fa-solid fa-chart-pie w-4 text-center" />
            Progres Bidang
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('data');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${activeTab === 'data'
              ? 'bg-emerald-600 text-white shadow'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
          >
            <i className="fa-solid fa-table-list w-4 text-center" />
            Data Pengajuan PBB
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('peta');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${activeTab === 'peta'
              ? 'bg-emerald-600 text-white shadow'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
          >
            <i className="fa-solid fa-map-location-dot w-4 text-center" />
            Peta Bidang PBB
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('laporan');
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${activeTab === 'laporan'
              ? 'bg-emerald-600 text-white shadow'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
          >
            <i className="fa-solid fa-flag w-4 text-center" />
            Laporan User
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('users');
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${activeTab === 'users'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
            >
              <i className="fa-solid fa-users-gear w-4 text-center" />
              Kelola User RT
            </button>
          )}

          <div className="pt-3 mt-3 border-t border-slate-800">
            <Link
              href="/"
              className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition"
            >
              <i className="fa-solid fa-map w-4 text-center" />
              Halaman Pendataan Publik
            </Link>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold">
              {user.nama_lengkap.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{user.nama_lengkap}</p>
              <p className="text-[11px] text-slate-400 truncate">@{user.username}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-red-600 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white transition"
          >
            <i className="fa-solid fa-right-from-bracket" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
            >
              <i className="fa-solid fa-bars" />
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900">
                {activeTab === 'progress'
                  ? 'Progres Pendataan Bidang PBB'
                  : activeTab === 'peta'
                    ? 'Peta Status Pengisian Bidang PBB'
                    : activeTab === 'laporan'
                      ? 'Laporan User & Kendala Bidang'
                      : activeTab === 'users'
                        ? 'Kelola Akun User RT & Admin'
                        : 'Kelola & Edit Data Pengajuan PBB'}
              </h1>
              <p className="text-xs text-slate-500">
                {progress?.wilayah
                  ? `Kel. ${progress.wilayah.nama_kelurahan}, Kec. ${progress.wilayah.nama_kecamatan} (${progress.kode_wilayah})`
                  : `Kode Wilayah ${progress?.kode_wilayah || '010004'}`}
                {isRt && (
                  <span className="ml-2 inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Hak Akses: RW {user.kode_rw} / RT {user.kode_rt}
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              loadProgress();
              if (activeTab === 'data') loadItems();
              if (activeTab === 'peta') {
                setTileVersion(Date.now());
                loadMapData();
              }
              if (activeTab === 'laporan') loadLaporan();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            <i className="fa-solid fa-rotate" />
            Refresh
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-6">
          {activeTab === 'progress' ? (
            loadingProgress || !progress ? (
              <div className="py-12 text-center text-sm text-slate-500">
                <i className="fa-solid fa-spinner fa-spin mr-2" />
                Memuat statistik progres...
              </div>
            ) : (
              <>
                {/* Cards Ringkasan Progres */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Total Bidang Wilayah</span>
                      <i className="fa-solid fa-vector-square text-sky-600 text-base" />
                    </div>
                    <div className="mt-2 text-2xl font-bold text-slate-900">
                      {progress.summary.total_bidang.toLocaleString('id-ID')}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Total persil terdaftar pada wilayah aktif
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Bidang Sudah Diisi</span>
                      <i className="fa-solid fa-circle-check text-emerald-600 text-base" />
                    </div>
                    <div className="mt-2 text-2xl font-bold text-emerald-600">
                      {progress.summary.sudah_diisi.toLocaleString('id-ID')}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {progress.summary.sudah_diisi} / {progress.summary.total_bidang} bidang
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Bidang Belum Diisi</span>
                      <i className="fa-solid fa-clock text-amber-500 text-base" />
                    </div>
                    <div className="mt-2 text-2xl font-bold text-amber-600">
                      {progress.summary.belum_diisi.toLocaleString('id-ID')}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Menunggu pendataan lapangan / warga
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Persentase Capaian</span>
                      <i className="fa-solid fa-percent text-indigo-600 text-base" />
                    </div>
                    <div className="mt-2 text-2xl font-bold text-indigo-600">
                      {progress.summary.persentase}%
                    </div>
                    <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${progress.summary.persentase}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Tabel Progres per RW & RT */}
                <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">
                      Rincian Progres Pengisian per RW &amp; RT
                    </h2>
                    <span className="text-xs text-slate-500">
                      Total Pengajuan Masuk: <strong>{progress.summary.total_pengajuan}</strong>
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-3">RW</th>
                          <th className="px-4 py-3">RT</th>
                          <th className="px-4 py-3">Sudah Diisi / Total</th>
                          <th className="px-4 py-3">Belum Diisi</th>
                          <th className="px-4 py-3">Persentase</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {progress.per_rt.map((row) => (
                          <tr key={`${row.kode_rw}-${row.kode_rt}`} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-semibold">RW {row.kode_rw}</td>
                            <td className="px-4 py-3 font-semibold">RT {row.kode_rt}</td>
                            <td className="px-4 py-3">
                              <span className="font-bold text-emerald-700">{row.sudah_diisi}</span> /{' '}
                              {row.total_bidang}
                            </td>
                            <td className="px-4 py-3 text-amber-700 font-medium">
                              {row.belum_diisi}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-24 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className="h-full bg-emerald-500 rounded-full"
                                    style={{ width: `${row.persentase}%` }}
                                  />
                                </div>
                                <span className="font-semibold text-slate-700">
                                  {row.persentase}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )
          ) : activeTab === 'peta' ? (
            /* Tab Peta Bidang PBB */
            <div className="space-y-4">
              {/* Filter RW/RT + Legenda Warna */}
              <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={filterRw}
                    disabled={isRt}
                    onChange={(e) => {
                      setFilterRw(e.target.value);
                      setFilterRt('');
                    }}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white disabled:bg-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Semua RW</option>
                    {rwOptions.map((rw) => (
                      <option key={rw} value={rw}>
                        RW {rw}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filterRt}
                    disabled={isRt}
                    onChange={(e) => setFilterRt(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white disabled:bg-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Semua RT</option>
                    {rtOptions.map((rt) => (
                      <option key={rt} value={rt}>
                        RT {rt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Legenda Warna Bidang */}
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block h-3.5 w-3.5 rounded bg-emerald-500/60 border-2 border-emerald-700" />
                    <span className="font-medium text-slate-700">
                      Sudah Diisi ({mapData?.summary.sudah_diisi ?? 0})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block h-3.5 w-3.5 rounded bg-red-400/40 border border-red-600" />
                    <span className="font-medium text-slate-700">
                      Belum Diisi ({mapData?.summary.belum_diisi ?? 0})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-full bg-emerald-500 border-2 border-emerald-950" />
                    <span className="font-medium text-slate-700">
                      Titik Pengajuan ({mapData?.summary.total_titik ?? 0})
                    </span>
                  </div>
                </div>
              </div>

              {loadingMap ? (
                <div className="rounded-2xl bg-white border border-slate-200 py-16 text-center text-sm text-slate-500">
                  <i className="fa-solid fa-spinner fa-spin mr-2" />
                  Memuat peta bidang...
                </div>
              ) : (
                <AdminMapView
                  geojson={mapData?.geojson ?? null}
                  points={mapData?.points ?? []}
                  tileVersion={tileVersion}
                  onSelectPoint={(id) => openEditModal(id)}
                />
              )}
            </div>
          ) : activeTab === 'laporan' ? (
            /* Tab Laporan User (terfilter per RT & RW) */
            <div className="space-y-4">
              <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama pelapor, telp, catatan..."
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                />
                <select
                  value={filterRw}
                  disabled={isRt}
                  onChange={(e) => {
                    setFilterRw(e.target.value);
                    setFilterRt('');
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white disabled:bg-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Semua RW</option>
                  {rwOptions.map((rw) => (
                    <option key={rw} value={rw}>
                      RW {rw}
                    </option>
                  ))}
                </select>
                <select
                  value={filterRt}
                  disabled={isRt}
                  onChange={(e) => setFilterRt(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white disabled:bg-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Semua RT</option>
                  {rtOptions.map((rt) => (
                    <option key={rt} value={rt}>
                      RT {rt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                {loadingLaporan ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    <i className="fa-solid fa-spinner fa-spin mr-2" />
                    Memuat laporan user...
                  </div>
                ) : laporanList.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    Belum ada laporan user untuk wilayah/filter ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-3">RW / RT</th>
                          <th className="px-4 py-3">Pelapor</th>
                          <th className="px-4 py-3">Catatan Laporan</th>
                          <th className="px-4 py-3">Lokasi &amp; Persil</th>
                          <th className="px-4 py-3">Waktu</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {laporanList.map((lap) => (
                          <tr key={lap.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 whitespace-nowrap font-semibold">
                              RW {lap.rw || '-'} / RT {lap.rt || '-'}
                              <div className="text-[11px] font-normal text-slate-500">
                                {lap.kelurahan || '-'}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">
                                {lap.nama_pelapor}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {lap.nomor_telp_pelapor}
                              </div>
                            </td>
                            <td className="px-4 py-3 max-w-sm">
                              <span className="inline-block mb-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                {lap.jenis_laporan}
                              </span>
                              <p className="text-slate-800 whitespace-pre-line">
                                {lap.catatan}
                              </p>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-600">
                              <div>
                                {lap.lat.toFixed(5)}, {lap.lng.toFixed(5)}
                              </div>
                              <div className="font-sans text-slate-500">
                                Persil: {lap.persil_id ? `#${lap.persil_id}` : 'Luar BPN'}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-[11px] text-slate-500">
                              {new Date(lap.created_at).toLocaleString('id-ID')}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <select
                                value={lap.status_laporan}
                                onChange={(e) =>
                                  updateLaporanStatus(
                                    lap.id,
                                    e.target.value as 'baru' | 'diproses' | 'selesai'
                                  )
                                }
                                className="rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
                              >
                                <option value="baru">baru</option>
                                <option value="diproses">diproses</option>
                                <option value="selesai">selesai</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === 'users' && isAdmin ? (
            /* Tab Kelola User RT */
            <div className="space-y-5">
              <form
                onSubmit={handleCreateUser}
                className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm space-y-4"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <i className="fa-solid fa-user-plus text-emerald-600" />
                  Tambah Akun User RT / Admin
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newUser.username}
                    onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                    placeholder="Username (mis. rt002_rw001)"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    placeholder="Password (min. 6 karakter)"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    required
                    value={newUser.nama_lengkap}
                    onChange={(e) => setNewUser({ ...newUser, nama_lengkap: e.target.value })}
                    placeholder="Nama Lengkap (mis. Ketua RT 002)"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <select
                    value={newUser.role}
                    onChange={(e) =>
                      setNewUser({ ...newUser, role: e.target.value as 'rt' | 'admin' })
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    <option value="rt">Role: Ketua RT (Periksa Data RT/RW)</option>
                    <option value="admin">Role: Admin Penuh</option>
                  </select>
                  {newUser.role === 'rt' && (
                    <>
                      <input
                        type="text"
                        required
                        maxLength={3}
                        value={newUser.kode_rw}
                        onChange={(e) =>
                          setNewUser({
                            ...newUser,
                            kode_rw: e.target.value.replace(/\D/g, ''),
                          })
                        }
                        placeholder="Kode RW (mis. 001)"
                        className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        required
                        maxLength={3}
                        value={newUser.kode_rt}
                        onChange={(e) =>
                          setNewUser({
                            ...newUser,
                            kode_rt: e.target.value.replace(/\D/g, ''),
                          })
                        }
                        placeholder="Kode RT (mis. 002)"
                        className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </>
                  )}
                </div>

                {userFeedback && (
                  <div
                    className={`rounded-xl border p-3 text-xs font-medium ${userFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                      : 'bg-red-50 border-red-500 text-red-800'
                      }`}
                  >
                    {userFeedback.text}
                  </div>
                )}

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white"
                >
                  <i className="fa-solid fa-plus" />
                  Simpan User Baru
                </button>
              </form>

              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-bold">
                  Daftar User Terdaftar
                </div>
                {loadingUsers ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    Memuat daftar user...
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-3">Username</th>
                          <th className="px-4 py-3">Nama Lengkap</th>
                          <th className="px-4 py-3">Role</th>
                          <th className="px-4 py-3">Scope RW / RT</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {managedUsers.map((u) => (
                          <tr key={u.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-mono font-semibold">@{u.username}</td>
                            <td className="px-4 py-3">{u.nama_lengkap}</td>
                            <td className="px-4 py-3 uppercase font-semibold">{u.role}</td>
                            <td className="px-4 py-3">
                              {u.role === 'rt'
                                ? `RW ${u.kode_rw || '-'} / RT ${u.kode_rt || '-'}`
                                : 'Semua RW/RT'}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${u.aktif
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                                  }`}
                              >
                                {u.aktif ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => toggleUserActive(u)}
                                className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100"
                              >
                                {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                              {u.id !== user.id && (
                                <button
                                  type="button"
                                  onClick={() => deleteManagedUser(u)}
                                  className="rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                                >
                                  Hapus
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Tab Data Pengajuan + Sortir RW/RT + Export Excel + Edit Modal */
            <div className="space-y-4">
              {/* Filter & Sort Bar */}
              <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari NOP, Nama, NIB, Alamat..."
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                />

                <select
                  value={filterRw}
                  disabled={isRt}
                  onChange={(e) => {
                    setFilterRw(e.target.value);
                    setFilterRt('');
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white disabled:bg-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Semua RW</option>
                  {rwOptions.map((rw) => (
                    <option key={rw} value={rw}>
                      RW {rw}
                    </option>
                  ))}
                </select>

                <select
                  value={filterRt}
                  disabled={isRt}
                  onChange={(e) => setFilterRt(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white disabled:bg-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Semua RT</option>
                  {rtOptions.map((rt) => (
                    <option key={rt} value={rt}>
                      RT {rt}
                    </option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'rw_rt' | 'created_at' | 'nama_pemilik')
                  }
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="rw_rt">Sortir: RW &amp; RT</option>
                  <option value="created_at">Sortir: Tanggal Masuk</option>
                  <option value="nama_pemilik">Sortir: Nama Wajib Pajak</option>
                </select>

                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="asc">Urutan: Naik (A-Z / 001-999)</option>
                  <option value="desc">Urutan: Turun (Z-A / Terbaru)</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-bold text-white transition"
                >
                  <i className="fa-solid fa-file-excel" />
                  Export Excel
                </button>
              </div>

              {/* Tabel Data Masuk */}
              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                {loadingItems ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    <i className="fa-solid fa-spinner fa-spin mr-2" />
                    Memuat data pengajuan...
                  </div>
                ) : items.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-500">
                    Belum ada data pengajuan yang sesuai filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-3 text-center">Aksi</th>
                          <th className="px-4 py-3">RW / RT</th>
                          <th className="px-4 py-3">NOP &amp; NIB</th>
                          <th className="px-4 py-3">Wajib Pajak &amp; Pemilik</th>
                          <th className="px-4 py-3">Alamat &amp; Wilayah</th>
                          <th className="px-4 py-3">Lokasi</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">&nbsp;</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => openEditModal(item.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition"
                              >
                                <i className="fa-solid fa-pen-to-square" />
                                Cek
                              </button>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap font-semibold">
                              RW {item.kode_rw || '-'} / RT {item.kode_rt || '-'}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-mono font-semibold text-slate-900">
                                {item.nop_input}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                NIB: {item.nomor_nib || '-'}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">
                                {item.nama_pemilik}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Pemilik: {item.nama_pemilik_objek_pajak || '-'}
                              </div>
                            </td>
                            <td className="px-4 py-3 max-w-xs">
                              <div className="truncate">{item.alamat || '-'}</div>
                              <div className="text-[11px] text-slate-500">
                                {item.nama_kelurahan || '-'}, {item.nama_kecamatan || '-'}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-600">
                              {item.lat !== null && item.lng !== null
                                ? `${item.lat.toFixed(5)}, ${item.lng.toFixed(5)}`
                                : '-'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${item.status_verifikasi === 'terverifikasi_final'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : item.status_verifikasi.includes('ditolak')
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                  }`}
                              >
                                {item.status_verifikasi}
                              </span>
                            </td>
                            <td className="px-4 py-3 flex gap-2">
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => hapusData(item.id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition"
                                >
                                  <i className="fa-solid fa-trash" />
                                  Hapus
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modal Cek & Edit Data + Lokasi Leaflet */}
      {(loadingEdit || editing) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold flex items-center gap-2">
                <i className="fa-solid fa-pen-ruler text-emerald-400" />
                {editing ? `Cek & Edit Pengajuan #${editing.id}` : 'Memuat detail...'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-slate-300 hover:text-white"
              >
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>

            {loadingEdit || !editing ? (
              <div className="p-10 text-center text-sm text-slate-500">
                <i className="fa-solid fa-spinner fa-spin mr-2" />
                Memuat detail data...
              </div>
            ) : (
              <form onSubmit={handleSaveEdit} className="p-5 overflow-y-auto space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Peta Edit Lokasi */}
                  <div className="lg:col-span-5 space-y-2.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Edit Lokasi Objek Pajak (Geser Pin / Klik Peta)
                    </label>
                    <LeafletMapPicker
                      lat={editing.lat}
                      lng={editing.lng}
                      heightClass="h-64 sm:h-72"
                      onSelectLocation={(lat, lng) =>
                        setEditing((prev) =>
                          prev
                            ? {
                              ...prev,
                              lat: Number(lat.toFixed(6)),
                              lng: Number(lng.toFixed(6)),
                            }
                            : null
                        )
                      }
                    />
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <div>
                        <span className="text-slate-500 block">Lat</span>
                        <span className="font-mono font-semibold">{editing.lat ?? '-'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Lng</span>
                        <span className="font-mono font-semibold">{editing.lng ?? '-'}</span>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 space-y-1 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                      <div>
                        <strong>Dibuat:</strong>{' '}
                        {new Date(editing.created_at).toLocaleString('id-ID')}
                      </div>
                      <div>
                        <strong>Diperbarui:</strong>{' '}
                        {new Date(editing.updated_at).toLocaleString('id-ID')}
                      </div>
                      <div>
                        <strong>Perangkat:</strong>{' '}
                        {String(editing.device_info?.platform || '-')}
                      </div>
                    </div>
                  </div>

                  {/* Form Field Edit */}
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        NOP (18 Digit)
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={18}
                        value={editing.nop_input}
                        onChange={(e) =>
                          setEditing({ ...editing, nop_input: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nomor NIB
                      </label>
                      <input
                        type="text"
                        value={editing.nomor_nib || ''}
                        onChange={(e) =>
                          setEditing({ ...editing, nomor_nib: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Wajib Pajak
                      </label>
                      <input
                        type="text"
                        required
                        value={editing.nama_pemilik}
                        onChange={(e) =>
                          setEditing({ ...editing, nama_pemilik: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Pemilik Objek Pajak
                      </label>
                      <input
                        type="text"
                        required
                        value={editing.nama_pemilik_objek_pajak || ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            nama_pemilik_objek_pajak: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        NIK (16 Digit)
                      </label>
                      <input
                        type="text"
                        maxLength={16}
                        value={editing.nik}
                        onChange={(e) => setEditing({ ...editing, nik: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nomor WA
                      </label>
                      <input
                        type="text"
                        required
                        value={editing.nomor_wa}
                        onChange={(e) =>
                          setEditing({ ...editing, nomor_wa: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        RW
                      </label>
                      <input
                        type="text"
                        required
                        disabled={isRt}
                        maxLength={3}
                        value={editing.kode_rw || ''}
                        onChange={(e) =>
                          setEditing({ ...editing, kode_rw: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        RT
                      </label>
                      <input
                        type="text"
                        required
                        disabled={isRt}
                        maxLength={3}
                        value={editing.kode_rt || ''}
                        onChange={(e) =>
                          setEditing({ ...editing, kode_rt: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Alamat
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={editing.alamat || ''}
                        onChange={(e) =>
                          setEditing({ ...editing, alamat: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Status Verifikasi
                      </label>
                      <select
                        value={editing.status_verifikasi}
                        onChange={(e) =>
                          setEditing({ ...editing, status_verifikasi: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
                      >
                        <option value="menunggu_rt">menunggu_rt</option>
                        <option value="disetujui_rt">disetujui_rt</option>
                        <option value="ditolak_rt">ditolak_rt</option>
                        {isAdmin && (
                          <>
                            <option value="terverifikasi_final">terverifikasi_final</option>
                            <option value="ditolak_admin">ditolak_admin</option>
                          </>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Catatan Verifikator
                      </label>
                      <input
                        type="text"
                        value={editing.catatan_verifikator || ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            catatan_verifikator: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {editFeedback && (
                  <div
                    className={`rounded-xl border p-3 text-xs font-medium flex items-center gap-2 ${editFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                      : 'bg-red-50 border-red-500 text-red-800'
                      }`}
                  >
                    <i
                      className={`fa-solid ${editFeedback.type === 'success'
                        ? 'fa-circle-check text-emerald-600'
                        : 'fa-circle-xmark text-red-600'
                        }`}
                    />
                    <span>{editFeedback.text}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 px-5 py-2 text-xs font-bold text-white"
                  >
                    <i className="fa-solid fa-floppy-disk" />
                    {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
