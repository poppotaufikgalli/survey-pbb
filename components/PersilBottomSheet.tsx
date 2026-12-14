'use client';

import React, { useEffect, useState } from 'react';

export interface PersilItem {
  persil_id: number | string;
  nib_bpn?: string | null;
  nop_utama?: string | null;
  status_pendataan?: string | null;
  kode_kelurahan?: string | null;
  kode_wilayah?: string | null;
  kode_rw?: string | null;
  kode_rt?: string | null;
  luas_bpn_m2?: number | null;
}

export interface PengajuanPayload {
  persil_id: number | string;
  nama_pemilik: string;
  nik: string;
  nop_input: string;
  nomor_shm: string;
  nib_bpn: string;
  nomor_telp: string;
  kode_rw: string;
  kode_rt: string;
  gps: { lat: number; lng: number } | null;
  foto_bukti: File | null;
}

interface PersilBottomSheetProps {
  persil: PersilItem;
  gpsCoords: { lat: number; lng: number } | null;
  onRefreshGps: () => void;
  onClose: () => void;
  onSubmit: (payload: PengajuanPayload) => Promise<{ ok: boolean; message: string }>;
}

export default function PersilBottomSheet({
  persil,
  gpsCoords,
  onRefreshGps,
  onClose,
  onSubmit,
}: PersilBottomSheetProps) {
  const [expanded, setExpanded] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [namaPemilik, setNamaPemilik] = useState('');
  const [nik, setNik] = useState('');
  const [nopInput, setNopInput] = useState(persil.nop_utama ?? '');
  const [nomorShm, setNomorShm] = useState('');
  const [nibBpn, setNibBpn] = useState(persil.nib_bpn ?? '');
  const [nomorTelp, setNomorTelp] = useState('');
  const [kodeRw, setKodeRw] = useState(persil.kode_rw ?? '');
  const [kodeRt, setKodeRt] = useState(persil.kode_rt ?? '');
  const [fotoBukti, setFotoBukti] = useState<File | null>(null);

  useEffect(() => {
    setNopInput(persil.nop_utama ?? '');
    setNibBpn(persil.nib_bpn ?? '');
    setKodeRw(persil.kode_rw ?? '');
    setKodeRt(persil.kode_rt ?? '');
    setStatusMessage(null);
    setExpanded(true);
  }, [persil]);

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);

    if (!/^\d{16}$/.test(nik)) {
      setStatusMessage({ type: 'err', text: 'NIK harus terdiri dari tepat 16 digit angka.' });
      return;
    }

    if (nopInput && !/^\d{18}$/.test(nopInput)) {
      setStatusMessage({ type: 'err', text: 'NOP PBB harus terdiri dari tepat 18 digit angka.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSubmit({
        persil_id: persil.persil_id,
        nama_pemilik: namaPemilik.trim(),
        nik,
        nop_input: nopInput,
        nomor_shm: nomorShm.trim(),
        nib_bpn: nibBpn.trim(),
        nomor_telp: nomorTelp.trim(),
        kode_rw: kodeRw.trim(),
        kode_rt: kodeRt.trim(),
        gps: gpsCoords,
        foto_bukti: fotoBukti,
      });

      setStatusMessage({
        type: res.ok ? 'ok' : 'err',
        text: res.message,
      });
    } catch {
      setStatusMessage({
        type: 'err',
        text: 'Terjadi kesalahan saat mengirim data ke server.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-20 flex flex-col rounded-t-3xl bg-white text-slate-900 shadow-2xl ring-1 ring-slate-200 transition-all duration-200 ${expanded ? 'max-h-[85dvh]' : 'max-h-28'
        }`}
    >
      {/* Gagang tarik untuk melipat/membuka bottom sheet di HP */}
      <div className="sticky top-0 z-10 rounded-t-3xl bg-white px-4 pt-2.5 pb-3 border-b border-slate-100">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-label="Lipat atau buka form"
          className="mx-auto mb-2 block h-1.5 w-12 rounded-full bg-slate-300"
        />

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-bold text-slate-900">
                Persil #{persil.persil_id}
              </h2>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {persil.status_pendataan || 'belum_terdata'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              Kel: {persil.kode_kelurahan || '-'} · Luas BPN:{' '}
              {persil.luas_bpn_m2 ? `${persil.luas_bpn_m2} m²` : '-'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-200"
          >
            Tutup
          </button>
        </div>
      </div>

      {/* Isi form dapat di-scroll di layar HP */}
      {expanded && (
        <form onSubmit={handleFormSubmit} className="space-y-3 overflow-y-auto px-4 py-3 pb-7 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Lengkap Pemilik / Wajib Pajak *
            </label>
            <input
              type="text"
              required
              autoComplete="name"
              value={namaPemilik}
              onChange={(e) => setNamaPemilik(e.target.value)}
              placeholder="Sesuai KTP / SPPT PBB"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                NIK (16 Digit) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={16}
                required
                value={nik}
                onChange={(e) => setNik(e.target.value.replace(/\D/g, ''))}
                placeholder="16 digit NIK"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tracking-wide focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                NOP PBB (18 Digit)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={18}
                value={nopInput}
                onChange={(e) => setNopInput(e.target.value.replace(/\D/g, ''))}
                placeholder="18 digit NOP"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm tracking-wide focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nomor SHM / Hak
              </label>
              <input
                type="text"
                value={nomorShm}
                onChange={(e) => setNomorShm(e.target.value)}
                placeholder="Opsional"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                NIB BPN
              </label>
              <input
                type="text"
                value={nibBpn}
                onChange={(e) => setNibBpn(e.target.value)}
                placeholder="NIB bidang"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                No. HP / WhatsApp *
              </label>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={nomorTelp}
                onChange={(e) => setNomorTelp(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  RW
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={kodeRw}
                  onChange={(e) => setKodeRw(e.target.value.replace(/\D/g, ''))}
                  placeholder="001"
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-center text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  RT
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  value={kodeRt}
                  onChange={(e) => setKodeRt(e.target.value.replace(/\D/g, ''))}
                  placeholder="001"
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-center text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Foto Objek / SPPT / Dokumen (Kamera HP)
            </label>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => setFotoBukti(e.target.files?.[0] ?? null)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            {fotoBukti && (
              <p className="mt-1 text-[11px] text-slate-600">
                File terpilih: {fotoBukti.name} ({Math.round(fotoBukti.size / 1024)} KB)
              </p>
            )}
          </div>

          {/* Info koordinat GPS perangkat */}
          <div className="flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-700">
            <span>
              GPS:{' '}
              {gpsCoords
                ? `${gpsCoords.lat.toFixed(6)}, ${gpsCoords.lng.toFixed(6)}`
                : 'Belum terambil'}
            </span>
            <button
              type="button"
              onClick={onRefreshGps}
              className="font-semibold text-emerald-700 underline"
            >
              Ambil GPS
            </button>
          </div>

          {statusMessage && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${statusMessage.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                : 'bg-red-50 text-red-800 ring-1 ring-red-200'
                }`}
            >
              {statusMessage.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm active:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? 'Mengirim Data...' : 'Simpan & Kirim Pengajuan'}
          </button>
        </form>
      )}
    </div>
  );
}