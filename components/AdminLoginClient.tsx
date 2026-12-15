'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function AdminLoginClient() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || 'Login gagal.');
      } else {
        router.push('/admin');
        router.refresh();
      }
    } catch {
      setError('Terjadi gangguan jaringan saat login.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow">
            <i className="fa-solid fa-user-shield text-xl" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Login Admin WebGIS PBB</h1>
            <p className="text-xs text-slate-500">
              Masuk untuk memantau progres dan verifikasi data objek pajak
            </p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Username
            </label>
            <div className="relative">
              <i className="fa-solid fa-user absolute left-3.5 top-3 text-slate-400 text-xs" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 text-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <i className="fa-solid fa-lock absolute left-3.5 top-3 text-slate-400 text-xs" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 text-slate-700"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-400 p-3 text-xs font-medium text-red-800 flex items-center gap-2">
              <i className="fa-solid fa-circle-xmark text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 px-4 py-2.5 text-sm font-bold text-white transition"
          >
            {loading ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" />
                Memproses...
              </>
            ) : (
              <>
                <i className="fa-solid fa-right-to-bracket" />
                Masuk ke Dashboard Admin
              </>
            )}
          </button>
        </form>

        <div className="border-t border-slate-100 pt-4 flex items-center justify-between text-xs text-slate-500">
          <Link href="/" className="hover:text-emerald-600 font-medium flex items-center gap-1.5">
            <i className="fa-solid fa-arrow-left" />
            Kembali ke Peta Publik
          </Link>
        </div>
      </div>
    </div>
  );
}
