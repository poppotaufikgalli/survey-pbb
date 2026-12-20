'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import LeafletMapPicker, { PersilGeoProps } from '@/components/LeafletMapPicker';
import { toast } from 'sonner';

interface WilayahInfo {
    kode_wilayah: string;
    kode_kecamatan: string;
    kode_kelurahan: string;
    nama_kecamatan: string;
    nama_kelurahan: string;
    bbox: [number, number, number, number] | null;
}

interface RtRwItem {
    kode_rw: string;
    kode_rt: string;
    total_bidang: number;
    sudah_diisi: number;
}

interface LookupResult {
    found_persil: boolean;
    already_filled: boolean;
    persil: {
        persil_id: number;
        nib_bpn: string | null;
        nop_utama: string | null;
        kode_rw: string | null;
        kode_rt: string | null;
        luas_bpn_m2: number | null;
        status_pendataan: string;
        jumlah_pengajuan: number;
    } | null;
    existing_submissions: Array<{
        id: number;
        nop_input: string;
        nama_pemilik: string;
        nomor_nib: string | null;
        status_verifikasi: string;
        created_at: string;
    }>;
}

export default function PbbPendataanClient() {
    const [mode, setMode] = useState<'menu' | 'form'>('menu');
    const [step, setStep] = useState<1 | 2>(1);
    const [loadingWilayah, setLoadingWilayah] = useState(true);
    const [wilayah, setWilayah] = useState<WilayahInfo | null>(null);
    const [kodeWilayah, setKodeWilayah] = useState('010004');
    const [rtrwList, setRtrwList] = useState<RtRwItem[]>([]);

    // GeoJSON persil untuk Leaflet
    const [geojson, setGeojson] = useState<GeoJSON.FeatureCollection | null>(null);

    // GPS & Lokasi Objek
    const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'active' | 'error'>('idle');
    const [gpsError, setGpsError] = useState<string | null>(null);
    const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
    const [objekCoords, setObjekCoords] = useState<{ lat: number; lng: number } | null>(null);
    const [matchedPersilId, setMatchedPersilId] = useState<number | null>(null);

    // Hasil pengecekan sebelum pengisian
    const [checkingLookup, setCheckingLookup] = useState(false);
    const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);

    // Form state
    const [form, setForm] = useState({
        nop: '',
        nomor_nib: '',
        nama_pemilik: '',
        nik: '',
        nama_pemilik_objek_pajak: '',
        alamat: '',
        rw: '',
        rt: '',
        nomor_wa: '',
    });

    const [reportForm, setReportForm] = useState({
        nama_pelapor: '',
        nomor_telp_pelapor: '',
        rw: '',
        rt: '',
        catatan: '',
    });
    const [submittingReport, setSubmittingReport] = useState(false);
    const [reportFeedback, setReportFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    const [submitting, setSubmitting] = useState(false);
    const [showAlreadyFilledModal, setShowAlreadyFilledModal] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const [showNotInBPNPoligonModal, setShowNotInBPNPoligonModal] = useState(false);
    const [submitFeedback, setSubmitFeedback] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    // Muat data wilayah aktif dari .env (WILAYAH_SELECTED)
    const loadSelected = useCallback(async () => {
        try {
            const res = await fetch('/api/wilayah/selected');
            if (res.ok) {
                const data = await res.json();
                setKodeWilayah(data.kode_wilayah || '010004');
                setWilayah(data.wilayah || null);
                setRtrwList(data.rtrw || []);
            }
        } catch (err) {
            console.error('Gagal memuat wilayah:', err);
        } finally {
            setLoadingWilayah(false);
        }
    }, []);

    useEffect(() => {
        loadSelected();
    }, [loadSelected]);

    // Kelompokkan RT berdasarkan RW untuk menu tombol
    const groupedByRw = useMemo(() => {
        const map = new Map<string, RtRwItem[]>();
        for (const item of rtrwList) {
            const list = map.get(item.kode_rw) || [];
            list.push(item);
            map.set(item.kode_rw, list);
        }
        return Array.from(map.entries());
    }, [rtrwList]);

    // Muat poligon persil GeoJSON untuk RW/RT terpilih (atau seluruh wilayah terpilih)
    const loadPersilGeojson = useCallback(async (rw?: string, rt?: string) => {
        try {
            const params = new URLSearchParams({ mode: 'geojson' });
            if (rw) params.set('rw', rw);
            if (rt) params.set('rt', rt);
            const res = await fetch(`/api/persil/lookup?${params.toString()}`);
            if (res.ok) {
                const fc = await res.json();
                setGeojson(fc);
            }
        } catch (err) {
            console.error('Gagal memuat GeoJSON persil:', err);
        }
    }, []);

    // Pengecekan bidang sebelum pengisian (berdasarkan lokasi dan/atau NIB)
    const runPreFillCheck = useCallback(
        async (lat?: number | null, lng?: number | null, nib?: string) => {
            if ((lat === null || lat === undefined || lng === null || lng === undefined) && !nib) {
                return;
            }
            setCheckingLookup(true);
            try {
                const params = new URLSearchParams();
                if (lat !== null && lat !== undefined && lng !== null && lng !== undefined) {
                    params.set('lat', String(lat));
                    params.set('lng', String(lng));
                }

                if (nib) params.set('nib', nib);


                const res = await fetch(`/api/persil/lookup?${params.toString()}`);
                if (res.ok) {
                    const data: LookupResult = await res.json();
                    setLookupResult(data);
                    if (data.persil) {
                        setMatchedPersilId(data.persil.persil_id);
                        var nib_bpn = process.env.NEXT_PUBLIC_BIDANG_REVEAL === 'true' && process.env.NEXT_PUBLIC_NIB_REVEAL === 'true' ? data.persil?.nib_bpn || '' : '';
                        setForm((prev) => ({
                            ...prev,
                            nomor_nib: data.found_persil ? nib_bpn : '',
                            rw: data.persil?.kode_rw || prev.rw || '',
                            rt: data.persil?.kode_rt || prev.rt || '',
                        }));
                    } else {
                        setMatchedPersilId(null);
                        setForm((prev) => ({
                            ...prev,
                            nomor_nib: '',
                            rw: '',
                            rt: '',
                        }));
                    }
                }
            } catch (err) {
                console.error('Gagal mengecek persil:', err);
            } finally {
                setCheckingLookup(false);
            }
        },
        []
    );

    // Wajib aktifkan GPS agar peta langsung menuju lokasi pengisi
    const requestGps = useCallback(
        (movePinToGps = true) => {
            if (!navigator.geolocation) {
                setGpsStatus('error');
                setGpsError('Browser/perangkat Anda tidak mendukung GPS (Geolocation).');
                return;
            }

            setGpsStatus('loading');
            setGpsError(null);

            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    const coords = {
                        lat: Number(pos.coords.latitude.toFixed(6)),
                        lng: Number(pos.coords.longitude.toFixed(6)),
                    };
                    setGpsCoords(coords);
                    setGpsStatus('active');
                    if (movePinToGps) {
                        setObjekCoords(coords);
                        runPreFillCheck(coords.lat, coords.lng, form.nomor_nib);
                    }
                },
                (err) => {
                    setGpsStatus('error');
                    if (err.code === err.PERMISSION_DENIED) {
                        setGpsError(
                            'Izin GPS ditolak. Aktifkan akses lokasi (GPS) pada perangkat dan browser Anda untuk melanjutkan pendataan.'
                        );
                    } else {
                        setGpsError(
                            'Gagal mendapatkan lokasi GPS. Pastikan GPS aktif dan sinyal memadai, lalu tekan Refresh Lokasi.'
                        );
                    }
                },
                { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
            );
        },
        [form.nomor_nib, runPreFillCheck]
    );

    const openFormMode = (rw?: string, rt?: string) => {
        setSubmitFeedback(null);
        setLookupResult(null);
        setForm((prev) => ({
            ...prev,
            rw: rw || '',
            rt: rt || '',
        }));
        setStep(1);
        setMode('form');
        loadPersilGeojson(rw, rt);
        requestGps(true);
    };

    const handleSelectMapLocation = (lat: number, lng: number, persil?: PersilGeoProps) => {
        const rounded = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
        setObjekCoords(rounded);
        if (persil) {
            setMatchedPersilId(persil.persil_id);
            setForm((prev) => ({
                ...prev,
                nomor_nib: persil.nib_bpn || prev.nomor_nib,
                rw: persil.kode_rw || prev.rw,
                rt: persil.kode_rt || prev.rt,
            }));
            runPreFillCheck(rounded.lat, rounded.lng, persil.nib_bpn || form.nomor_nib);
        } else {
            runPreFillCheck(rounded.lat, rounded.lng, form.nomor_nib);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitFeedback(null);

        if (gpsStatus !== 'active' || !gpsCoords) {
            setSubmitFeedback({
                type: 'error',
                text: 'GPS wajib aktif sebelum mengirim data. Silakan aktifkan GPS dan tekan Refresh Lokasi.',
            });
            return;
        }

        if (!objekCoords) {
            setSubmitFeedback({
                type: 'error',
                text: 'Silakan tandai lokasi objek pajak pada peta terlebih dahulu.',
            });
            return;
        }

        if (lookupResult?.already_filled) {
            setSubmitFeedback({
                type: 'error',
                text: 'Bidang ini sudah pernah diisi dan tidak dapat disimpan ulang.',
            });
            return;
        }

        setSubmitting(true);
        try {
            const deviceInfo = {
                userAgent: navigator.userAgent,
                platform: navigator.platform,
                language: navigator.language,
                screenWidth: window.screen?.width || null,
                screenHeight: window.screen?.height || null,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
            };

            const res = await fetch('/api/pengajuan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...form,
                    lat: objekCoords.lat,
                    lng: objekCoords.lng,
                    gps_lat: gpsCoords.lat,
                    gps_lng: gpsCoords.lng,
                    persil_id: matchedPersilId,
                    device_info: deviceInfo,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                setSubmitFeedback({
                    type: 'error',
                    text: data?.message || 'Gagal menyimpan data ke database.',
                });
                toast.error('Gagal menyimpan data ke database.');
            } else {
                setSubmitFeedback({
                    type: 'success',
                    text: `Data berhasil tersimpan ke database (ID #${data.id}). Terima kasih atas partisipasi Anda!`,
                });
                toast.success('Data berhasil tersimpan ke database.');
                setForm({
                    nop: '',
                    nomor_nib: '',
                    nama_pemilik: '',
                    nik: '',
                    nama_pemilik_objek_pajak: '',
                    alamat: '',
                    rw: '',
                    rt: '',
                    nomor_wa: '',
                });
                setLookupResult(null);
                setObjekCoords(null);
                setMatchedPersilId(null);
                setStep(1);
                setMode('menu');
                loadSelected();
            }
        } catch {
            setSubmitFeedback({
                type: 'error',
                text: 'Terjadi gangguan jaringan saat menyimpan data.',
            });
            toast.error('Terjadi gangguan jaringan saat menyimpan data.');
        } finally {
            setSubmitting(false);
        }
    };

    const openReportModal = () => {
        setReportFeedback(null);
        setReportForm((prev) => ({
            ...prev,
            rw: form.rw || lookupResult?.persil?.kode_rw || prev.rw || '',
            rt: form.rt || lookupResult?.persil?.kode_rt || prev.rt || '',
        }));
        setShowReportModal(true);
    };

    const handleSubmitReport = async (e: React.FormEvent) => {
        e.preventDefault();
        setReportFeedback(null);
        if (!objekCoords) {
            setReportFeedback({
                type: 'error',
                text: 'Koordinat lokasi belum tersedia.',
            });
            return;
        }
        setSubmittingReport(true);
        try {
            const jenis = lookupResult?.already_filled
                ? 'bidang_sudah_diisi'
                : 'tidak_terdaftar_bpn';
            const res = await fetch('/api/laporan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    persil_id: matchedPersilId ?? lookupResult?.persil?.persil_id ?? null,
                    lat: objekCoords.lat,
                    lng: objekCoords.lng,
                    rt: reportForm.rt,
                    rw: reportForm.rw,
                    kelurahan: wilayah?.nama_kelurahan || '',
                    nama_pelapor: reportForm.nama_pelapor,
                    nomor_telp_pelapor: reportForm.nomor_telp_pelapor,
                    catatan: reportForm.catatan,
                    jenis_laporan: jenis,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                setReportFeedback({
                    type: 'error',
                    text: data?.message || 'Gagal mengirim laporan.',
                });
            } else {
                setReportFeedback({
                    type: 'success',
                    text: data?.message || 'Laporan berhasil dikirim.',
                });
                setReportForm({
                    nama_pelapor: '',
                    nomor_telp_pelapor: '',
                    rw: reportForm.rw,
                    rt: reportForm.rt,
                    catatan: '',
                });
            }
        } catch {
            setReportFeedback({
                type: 'error',
                text: 'Terjadi gangguan jaringan saat mengirim laporan.',
            });
        } finally {
            setSubmittingReport(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
            {/* Header Responsive */}
            <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md">
                <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white shadow">
                            <i className="fa-solid fa-map-location-dot text-lg" />
                        </div>
                        <div>
                            <h1 className="text-sm sm:text-base font-bold tracking-tight">
                                Pendataan Objek Pajak PBB
                            </h1>
                            <p className="text-xs text-slate-300 flex items-center gap-1.5">
                                <i className="fa-solid fa-location-dot text-emerald-400" />
                                {loadingWilayah ? (
                                    'Memuat wilayah...'
                                ) : wilayah ? (
                                    <span>
                                        Kel. {wilayah.nama_kelurahan}
                                        <span className="hidden sm:block">, Kec. {wilayah.nama_kecamatan}</span>
                                    </span>
                                ) : (
                                    <span>Kode Wilayah: {kodeWilayah}</span>
                                )}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {mode === 'form' && (
                            <button
                                type="button"
                                onClick={() => setMode('menu')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100 transition"
                            >
                                <i className="fa-solid fa-arrow-left" />
                                <span className='hidden sm:block'>Menu Wilayah</span>
                            </button>
                        )}
                        <Link
                            href="/admin"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition"
                        >
                            <i className="fa-solid fa-user-shield" />
                            <span className='hidden sm:block'>Admin</span>
                        </Link>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-5">
                {mode === 'menu' ? (
                    <div className="space-y-6">
                        {submitFeedback && (
                            <div
                                className={`rounded-2xl border p-4 text-xs sm:text-sm font-medium flex items-start justify-between gap-3 ${submitFeedback.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                                    : 'bg-red-50 border-red-500 text-red-800'
                                    }`}
                            >
                                <div className="flex items-start gap-2.5">
                                    <i
                                        className={`fa-solid ${submitFeedback.type === 'success'
                                            ? 'fa-circle-check text-emerald-600'
                                            : 'fa-circle-xmark text-red-600'
                                            } text-base mt-0.5`}
                                    />
                                    <span>{submitFeedback.text}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSubmitFeedback(null)}
                                    className="text-slate-500 hover:text-slate-800"
                                >
                                    <i className="fa-solid fa-xmark" />
                                </button>
                            </div>
                        )}

                        {/* Banner Pengisian Langsung */}
                        <section className="rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-800 p-5 sm:p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div className="space-y-1.5">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
                                    <i className="fa-solid fa-bolt" />
                                    Akses Cepat
                                </span>
                                <h2 className="text-lg sm:text-xl font-bold">
                                    Pengisian Data Langsung dengan Form
                                </h2>
                                <p className="text-xs sm:text-sm text-emerald-100 max-w-xl">
                                    Langsung isi formulir pendataan PBB dengan deteksi lokasi GPS otomatis dan penandaan bidang di peta Leaflet.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => openFormMode()}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 px-5 py-3 text-sm font-bold shadow-md transition shrink-0"
                            >
                                <i className="fa-solid fa-pen-to-square" />
                                Isi Form Langsung
                            </button>
                        </section>

                        {/* Daftar Tombol Pilih RW & RT */}
                        <section className="rounded-2xl bg-white p-5 sm:p-6 shadow-sm border border-slate-200">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                                <div>
                                    <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                                        <i className="fa-solid fa-list-ul text-emerald-600" />
                                        Pilih Wilayah Berdasarkan RW &amp; RT
                                    </h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Menampilkan daftar RW dan RT pada wilayah aktif{' '}
                                        <span className="font-semibold text-slate-700">
                                            {wilayah ? `${wilayah.nama_kelurahan}, ${wilayah.nama_kecamatan}` : kodeWilayah}
                                        </span>
                                    </p>
                                </div>
                            </div>

                            {loadingWilayah ? (
                                <div className="py-10 text-center text-sm text-slate-500">
                                    <i className="fa-solid fa-spinner fa-spin mr-2" />
                                    Memuat daftar RW &amp; RT dari database...
                                </div>
                            ) : groupedByRw.length === 0 ? (
                                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800">
                                    Belum ada data RW/RT untuk wilayah {kodeWilayah}. Gunakan tombol{' '}
                                    <strong>Isi Form Langsung</strong> di atas.
                                </div>
                            ) : (
                                <div className="space-y-5">
                                    {groupedByRw.map(([rw, items]) => (
                                        <div
                                            key={rw}
                                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                                        >
                                            <div className="flex items-center justify-between mb-3">
                                                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 text-xs font-bold">
                                                        RW
                                                    </span>
                                                    RW {rw}
                                                </h3>
                                                <span className="text-xs text-slate-500">
                                                    {items.length} RT tersedia
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                                                {items.map((item) => {
                                                    const pct =
                                                        item.total_bidang > 0
                                                            ? Math.round((item.sudah_diisi / item.total_bidang) * 100)
                                                            : 0;
                                                    return (
                                                        <button
                                                            key={`${item.kode_rw}-${item.kode_rt}`}
                                                            type="button"
                                                            onClick={() => openFormMode(item.kode_rw, item.kode_rt)}
                                                            className="group flex flex-col items-start rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-emerald-500 hover:shadow-md transition"
                                                        >
                                                            <div className="flex w-full items-center justify-between">
                                                                <span className="text-sm font-bold text-slate-900 group-hover:text-emerald-700">
                                                                    RT {item.kode_rt}
                                                                </span>
                                                                <i className="fa-solid fa-chevron-right text-[11px] text-slate-400 group-hover:text-emerald-600" />
                                                            </div>
                                                            <span className="mt-1 text-[11px] text-slate-500">
                                                                {item.sudah_diisi} / {item.total_bidang} bidang ({pct}%)
                                                            </span>
                                                            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                                                <div
                                                                    className="h-full bg-emerald-500 rounded-full"
                                                                    style={{ width: `${pct}%` }}
                                                                />
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </div>
                ) : (
                    /* Mode Form Pendataan dengan Stepper (Step 1: Peta & Info, Step 2: Form) */
                    <div className="space-y-4 pb-28">
                        {/* Stepper Header */}
                        <div className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
                            <div className="flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => setStep(1)}
                                    className="flex items-center gap-2.5 text-left group"
                                >
                                    <span
                                        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition ${step === 1
                                            ? 'bg-emerald-600 text-white shadow'
                                            : 'bg-emerald-100 text-emerald-700'
                                            }`}
                                    >
                                        {step > 1 ? <i className="fa-solid fa-check" /> : '1'}
                                    </span>
                                    <div>
                                        <span
                                            className={`block text-xs sm:text-sm font-bold ${step === 1 ? 'text-emerald-700' : 'text-slate-700'
                                                }`}
                                        >
                                            Peta &amp; Cek Bidang
                                        </span>
                                        <span className="hidden sm:block text-[11px] text-slate-500">
                                            Tandai lokasi objek &amp; cek status bidang
                                        </span>
                                    </div>
                                </button>

                                <div className="flex-1 h-0.5 bg-slate-200 mx-2">
                                    <div
                                        className={`h-full bg-emerald-500 transition-all ${step === 2 ? 'w-full' : 'w-0'
                                            }`}
                                    />
                                </div>

                                <button
                                    type="button"
                                    disabled={gpsStatus !== 'active' || !objekCoords}
                                    onClick={() => {
                                        if (lookupResult?.already_filled) {
                                            setShowAlreadyFilledModal(true);
                                            return;
                                        }
                                        setStep(2);
                                    }}
                                    className="flex items-center gap-2.5 text-left disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <span
                                        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition ${step === 2
                                            ? 'bg-emerald-600 text-white shadow'
                                            : 'bg-slate-200 text-slate-600'
                                            }`}
                                    >
                                        2
                                    </span>
                                    <div>
                                        <span
                                            className={`block text-xs sm:text-sm font-bold ${step === 2 ? 'text-emerald-700' : 'text-slate-700'
                                                }`}
                                        >
                                            Form Pengisian Data
                                        </span>
                                        <span className="hidden sm:block text-[11px] text-slate-500">
                                            Lengkapi data wajib pajak &amp; objek
                                        </span>
                                    </div>
                                </button>
                            </div>
                        </div>

                        {/* Status GPS Wajib */}
                        {gpsStatus !== 'active' && (
                            <div
                                className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${gpsStatus === 'error'
                                    ? 'bg-red-50 border-red-300 text-red-900'
                                    : 'bg-amber-50 border-amber-300 text-amber-900'
                                    }`}
                            >
                                <div className="flex items-start gap-3">
                                    <i
                                        className={`fa-solid ${gpsStatus === 'loading'
                                            ? 'fa-satellite-dish fa-spin'
                                            : 'fa-triangle-exclamation'
                                            } text-lg mt-0.5`}
                                    />
                                    <div className="text-xs sm:text-sm">
                                        <p className="font-bold">
                                            {gpsStatus === 'loading'
                                                ? 'Sedang mendeteksi lokasi GPS Anda...'
                                                : 'GPS Wajib Diaktifkan'}
                                        </p>
                                        <p className="mt-0.5">
                                            {gpsError ||
                                                'Aplikasi membutuhkan akses GPS perangkat agar peta langsung menuju lokasi Anda saat pengisian.'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => requestGps(true)}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white shrink-0"
                                >
                                    <i className="fa-solid fa-crosshairs" />
                                    Aktifkan / Refresh GPS
                                </button>
                            </div>
                        )}

                        {step === 1 ? (
                            /* STEP 1: Peta Leaflet + Informasi Pengecekan Bidang */
                            <div className="space-y-4">
                                <div className="rounded-2xl bg-white p-4 sm:p-5 shadow-sm border border-slate-200 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                            <i className="fa-solid fa-map-pin text-emerald-600" />
                                            Lokasi Objek Pajak
                                        </h2>
                                        <button
                                            type="button"
                                            onClick={() => requestGps(true)}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition"
                                        >
                                            <i className="fa-solid fa-arrows-rotate" />
                                            Refresh Lokasi
                                        </button>
                                    </div>

                                    <LeafletMapPicker
                                        lat={objekCoords?.lat ?? null}
                                        lng={objekCoords?.lng ?? null}
                                        gpsLat={gpsCoords?.lat ?? null}
                                        gpsLng={gpsCoords?.lng ?? null}
                                        bbox={wilayah?.bbox ?? null}
                                        geojson={geojson}
                                        heightClass="h-80 sm:h-96"
                                        onSelectLocation={handleSelectMapLocation}
                                    />
                                    {!lookupResult ? (
                                        <p className="text-xs text-slate-500">
                                            Menunggu lokasi GPS atau nomor NIB untuk memeriksa apakah bidang sudah terisi.
                                        </p>
                                    ) : !lookupResult.persil ? (
                                        <div className="rounded-xl bg-slate-50 border border-slate-300 p-3 text-xs text-slate-900 space-y-1.5">
                                            <p className="font-bold flex items-center gap-1.5 text-slate-800">
                                                <i className="fa-solid fa-xmark-circle" />
                                                Titik berada di luar poligon BPN terdaftar
                                            </p>
                                            <div className="grid grid-cols-3 gap-2 text-xs">
                                                <div>
                                                    <span className="text-slate-500 block">Latitude</span>
                                                    <span className="font-mono font-semibold text-slate-800">
                                                        {objekCoords ? objekCoords.lat : '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block">Longitude</span>
                                                    <span className="font-mono font-semibold text-slate-800">
                                                        {objekCoords ? objekCoords.lng : '-'}
                                                    </span>
                                                </div>
                                                <div className="flex items-end">
                                                    <button
                                                        type="button"
                                                        onClick={openReportModal}
                                                        className="px-1 underline rounded-xl text-xs text-amber-500 text-sm font-semibold hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <i className="fa-solid fa-triangle-exclamation" />
                                                        Buat Laporan
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ) : lookupResult.already_filled && lookupResult.persil?.jumlah_pengajuan > 0 ? (
                                        <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900 space-y-1.5">
                                            <p className="font-bold flex items-center gap-1.5 text-amber-800">
                                                <i className="fa-solid fa-triangle-exclamation" />
                                                Perhatian: Bidang Ini Sudah Memiliki Data!
                                            </p>
                                            <div className="flex flex-row justify-between items-center">
                                                <p>
                                                    Persil #{lookupResult.persil.persil_id} · NIB:{' '}
                                                    <strong>{lookupResult.persil.nib_bpn || '-'}</strong>
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={openReportModal}
                                                    className="px-1 underline rounded-xl text-xs text-amber-500 text-sm font-semibold hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                                                >
                                                    <i className="fa-solid fa-triangle-exclamation" />
                                                    Buat Laporan
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
                                            <p className="font-bold flex items-center gap-1.5">
                                                <i className="fa-solid fa-circle-check text-emerald-600" />
                                                Bidang Belum Terdata — Siap Diisi
                                            </p>

                                            <div className="grid grid-cols-3 gap-2 text-xs">
                                                <div>
                                                    <span className="text-slate-500 block">NIB</span>
                                                    <span className="font-mono font-semibold text-slate-800">
                                                        {lookupResult.persil ? lookupResult.persil.nib_bpn : '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block">Latitude</span>
                                                    <span className="font-mono font-semibold text-slate-800">
                                                        {objekCoords ? objekCoords.lat : '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block">Longitude</span>
                                                    <span className="font-mono font-semibold text-slate-800">
                                                        {objekCoords ? objekCoords.lng : '-'}
                                                    </span>
                                                </div>
                                            </div>
                                            <div>
                                                <p>
                                                    {process.env.NEXT_PUBLIC_BIDANG_REVEAL === "true" && process.env.NEXT_PUBLIC_NIB_REVEAL === "true" && (
                                                        <span>
                                                            Terdeteksi Persil #{lookupResult.persil.persil_id}
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                    <p className="text-[11px] text-slate-500">
                                        <i className="fa-solid fa-circle-info mr-1 text-sky-600" />
                                        Ketuk peta, {process.env.NEXT_PUBLIC_BIDANG_REVEAL === "true" ? "klik poligon bidang" : ""} atau geser pin hijau untuk menyesuaikan titik lokasi objek pajak.
                                    </p>
                                </div>
                            </div>
                        ) : (
                            /* STEP 2: Form Isian Data */
                            <div className="space-y-4">
                                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                                    <div className="flex items-center gap-2">
                                        <i className="fa-solid fa-location-dot text-emerald-600 text-sm" />
                                        <span>
                                            Lokasi terpilih:{' '}
                                            <strong className="font-mono">
                                                {objekCoords ? `${objekCoords.lat}, ${objekCoords.lng}` : '-'}
                                            </strong>
                                            {form.nomor_nib ? ` · NIB: ${form.nomor_nib}` : ''}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setStep(1)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-emerald-300 px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                                    >
                                        <i className="fa-solid fa-map" />
                                        Ubah Lokasi di Peta
                                    </button>
                                </div>

                                <form
                                    id="pbb-pendataan-form"
                                    onSubmit={handleSubmit}
                                    className="rounded-2xl bg-white p-5 sm:p-6 shadow-sm border border-slate-200 space-y-4"
                                >
                                    <div className="border-b border-slate-100 pb-3">
                                        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                            <i className="fa-solid fa-file-lines text-emerald-600" />
                                            Formulir Pendataan Objek Pajak PBB
                                        </h2>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            Lengkapi seluruh data wajib pajak dan objek pajak dengan benar.
                                        </p>
                                    </div>

                                    {lookupResult?.already_filled && (
                                        <div className="rounded-xl bg-red-50 border border-red-400 p-3.5 text-xs font-medium text-red-800 flex items-start gap-2.5">
                                            <i className="fa-solid fa-ban text-red-600 text-base mt-0.5" />
                                            <span>
                                                Bidang/NIB ini sudah terdata sebelumnya. Tombol simpan dinonaktifkan untuk mencegah pengisian ganda.
                                            </span>
                                        </div>
                                    )}

                                    {/* Wilayah dari Database */}
                                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 border border-slate-200 text-xs">
                                        <div>
                                            <span className="text-slate-500 block">Kelurahan</span>
                                            <span className="font-semibold text-slate-800">
                                                {wilayah?.nama_kelurahan || '-'}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-slate-500 block">Kecamatan</span>
                                            <span className="font-semibold text-slate-800">
                                                {wilayah?.nama_kecamatan || '-'}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="sm:col-span-2">
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                                            Nomor NIB (Otomatis dari Peta)
                                        </label>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                readOnly
                                                value={form.nomor_nib}
                                                onChange={(e) => setForm({ ...form, nomor_nib: e.target.value })}
                                                placeholder="Terisi otomatis dari NIB BPN pada peta"
                                                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                            {false && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        runPreFillCheck(
                                                            objekCoords?.lat,
                                                            objekCoords?.lng,
                                                            form.nomor_nib
                                                        )
                                                    }
                                                    className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-white shrink-0"
                                                >
                                                    <i className="fa-solid fa-magnifying-glass mr-1.5" />
                                                    Cek NIB
                                                </button>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            *) Pastikan NIB yang tertera sudah sesuai dengan NIB yang tertera di sertifikat/dokumen.
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                NOP (Nomor Objek Pajak - 18 Digit) <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                maxLength={18}
                                                inputMode="numeric"
                                                value={form.nop}
                                                onChange={(e) =>
                                                    setForm({ ...form, nop: e.target.value.replace(/\D/g, '') })
                                                }
                                                placeholder="Contoh: 217201000400100010"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                NIK (16 Digit) <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                maxLength={16}
                                                inputMode="numeric"
                                                value={form.nik}
                                                onChange={(e) =>
                                                    setForm({ ...form, nik: e.target.value.replace(/\D/g, '') })
                                                }
                                                placeholder="16 digit angka NIK"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Nama Wajib Pajak <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={form.nama_pemilik}
                                                onChange={(e) => setForm({ ...form, nama_pemilik: e.target.value })}
                                                placeholder="Nama sesuai SPPT / KTP"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Nama pada Surat Tanah/SHM/SHGB <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={form.nama_pemilik_objek_pajak}
                                                onChange={(e) =>
                                                    setForm({ ...form, nama_pemilik_objek_pajak: e.target.value })
                                                }
                                                placeholder="Nama pemilik tanah/bangunan"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Alamat Objek Pajak <span className="text-red-500">*</span>
                                            </label>
                                            <textarea
                                                required
                                                rows={2}
                                                value={form.alamat}
                                                onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                                                placeholder="Nama jalan, nomor rumah, blok/gang"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                RW <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                maxLength={3}
                                                inputMode="numeric"
                                                value={form.rw}
                                                onChange={(e) =>
                                                    setForm({ ...form, rw: e.target.value.replace(/\D/g, '') })
                                                }
                                                placeholder="Contoh: 001"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                RT <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                maxLength={3}
                                                inputMode="numeric"
                                                value={form.rt}
                                                onChange={(e) =>
                                                    setForm({ ...form, rt: e.target.value.replace(/\D/g, '') })
                                                }
                                                placeholder="Contoh: 002"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Nomor WhatsApp <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="tel"
                                                required
                                                value={form.nomor_wa}
                                                onChange={(e) => setForm({ ...form, nomor_wa: e.target.value })}
                                                placeholder="Contoh: 081234567890"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                            />
                                        </div>
                                    </div>

                                    {/* Notifikasi Sukses (Hijau) / Gagal (Merah) */}
                                    {submitFeedback && (
                                        <div
                                            className={`rounded-xl border p-3.5 text-xs sm:text-sm font-medium flex items-start gap-2.5 ${submitFeedback.type === 'success'
                                                ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                                                : 'bg-red-50 border-red-500 text-red-800'
                                                }`}
                                        >
                                            <i
                                                className={`fa-solid ${submitFeedback.type === 'success'
                                                    ? 'fa-circle-check text-emerald-600'
                                                    : 'fa-circle-xmark text-red-600'
                                                    } text-base mt-0.5`}
                                            />
                                            <span>{submitFeedback.text}</span>
                                        </div>
                                    )}

                                </form>
                            </div>
                        )}

                        {/* Bar Navigasi & Tombol Simpan Fixed di Bawah Layar */}
                        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
                            <div className="mx-auto max-w-5xl">
                                {step === 1 ? (
                                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                        <p className="hidden sm:block text-xs text-slate-600">
                                            {gpsStatus !== 'active' || !objekCoords
                                                ? 'Aktifkan GPS dan pastikan titik lokasi objek sudah tertandai untuk melanjutkan.'
                                                : 'Lokasi objek siap. Lanjutkan ke pengisian formulir data.'}
                                        </p>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                disabled={gpsStatus !== 'active' || !objekCoords}
                                                onClick={() => {
                                                    if (lookupResult?.already_filled) {
                                                        setShowAlreadyFilledModal(true);
                                                        return;
                                                    }

                                                    if (!lookupResult?.found_persil) {
                                                        setShowNotInBPNPoligonModal(true);
                                                        return;
                                                    }
                                                    setStep(2);
                                                }}
                                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed px-5 py-3 text-sm font-bold text-white shadow transition"
                                            >
                                                Lanjut ke Form Pengisian
                                                <i className="fa-solid fa-arrow-right" />
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setStep(1)}
                                            className="w-1/3 sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 transition"
                                        >
                                            <i className="fa-solid fa-arrow-left" />
                                            <span className="hidden sm:inline">Kembali ke Peta</span>
                                            <span className="sm:hidden">Peta</span>
                                        </button>
                                        <button
                                            type="submit"
                                            form="pbb-pendataan-form"
                                            disabled={
                                                submitting ||
                                                gpsStatus !== 'active' ||
                                                Boolean(lookupResult?.already_filled)
                                            }
                                            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed px-5 py-3 text-sm font-bold text-white shadow transition"
                                        >
                                            {submitting ? (
                                                <>
                                                    <i className="fa-solid fa-spinner fa-spin" />
                                                    Menyimpan Data...
                                                </>
                                            ) : (
                                                <>
                                                    <i className="fa-solid fa-paper-plane" />
                                                    Simpan Data Objek Pajak
                                                </>
                                            )}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                        {/* Popup Peringatan Bidang Sudah Diisi */}
                        {showAlreadyFilledModal && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                                <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4">
                                    <div className="flex items-start gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                                            <i className="fa-solid fa-ban text-lg" />
                                        </div>
                                        <div>
                                            <h3 className="text-base font-bold text-slate-900">
                                                Bidang Sudah Terisi
                                            </h3>
                                            <p className="text-xs text-slate-600 mt-1">
                                                Bidang atau lokasi ini sudah memiliki data pendataan sebelumnya sehingga tidak dapat diisi ulang. Silakan pilih titik atau bidang lain yang belum terdata.
                                            </p>
                                        </div>
                                    </div>

                                    {lookupResult?.existing_submissions &&
                                        lookupResult.existing_submissions.length > 0 && (
                                            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
                                                {lookupResult.existing_submissions.slice(0, 2).map((sub) => (
                                                    <div key={sub.id}>
                                                        <div>
                                                            NOP: <span className="font-mono font-semibold">{sub.nop_input}</span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            onClick={() => setShowAlreadyFilledModal(false)}
                                            className="rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white"
                                        >
                                            Mengerti
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                        {showNotInBPNPoligonModal && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                                <div className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4">
                                    <div className="flex items-start gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                                            <i className="fa-solid fa-ban text-lg" />
                                        </div>
                                        <div>
                                            <h3 className="text-base font-bold text-slate-900">
                                                Lokasi Berada Di Luar Poligon BPN
                                            </h3>
                                            <p className="text-xs text-slate-600 mt-1">
                                                Lokasi ini berada di luar area kerja BPN sehingga tidak dapat diisi ulang. Silakan pilih titik atau bidang lain yang belum terdata.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            onClick={() => setShowNotInBPNPoligonModal(false)}
                                            className="rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white"
                                        >
                                            Mengerti
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                        {/* Popup Laporan */}
                        {showReportModal && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
                                <form
                                    onSubmit={handleSubmitReport}
                                    className="w-full max-w-md rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                                                <i className="fa-solid fa-triangle-exclamation text-lg" />
                                            </div>
                                            <div>
                                                <h3 className="text-base font-bold text-slate-900">
                                                    Buat Laporan Bidang
                                                </h3>
                                                <p className="text-xs text-slate-600 mt-0.5">
                                                    {lookupResult?.already_filled
                                                        ? 'Laporkan kendala pada bidang yang sudah terisi'
                                                        : 'Laporkan bidang yang belum terdaftar di poligon BPN'}
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setShowReportModal(false)}
                                            className="text-slate-400 hover:text-slate-700"
                                        >
                                            <i className="fa-solid fa-xmark text-lg" />
                                        </button>
                                    </div>

                                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] text-slate-600 grid grid-cols-2 gap-2">
                                        <div>
                                            Koordinat:{' '}
                                            <strong className="font-mono text-slate-800">
                                                {objekCoords ? `${objekCoords.lat}, ${objekCoords.lng}` : '-'}
                                            </strong>
                                        </div>
                                        <div>
                                            Kelurahan:{' '}
                                            <strong className="text-slate-800">
                                                {wilayah?.nama_kelurahan || '-'}
                                            </strong>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Nama Pelapor <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={reportForm.nama_pelapor}
                                                onChange={(e) =>
                                                    setReportForm({ ...reportForm, nama_pelapor: e.target.value })
                                                }
                                                placeholder="Nama lengkap pelapor"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Nomor Telepon / WA Pelapor <span className="text-red-500">*</span>
                                            </label>
                                            <input
                                                type="tel"
                                                required
                                                value={reportForm.nomor_telp_pelapor}
                                                onChange={(e) =>
                                                    setReportForm({
                                                        ...reportForm,
                                                        nomor_telp_pelapor: e.target.value,
                                                    })
                                                }
                                                placeholder="Contoh: 081234567890"
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                                            />
                                        </div>

                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                    RW
                                                </label>
                                                <input
                                                    type="text"
                                                    maxLength={3}
                                                    inputMode="numeric"
                                                    value={reportForm.rw}
                                                    onChange={(e) =>
                                                        setReportForm({
                                                            ...reportForm,
                                                            rw: e.target.value.replace(/\D/g, ''),
                                                        })
                                                    }
                                                    placeholder="001"
                                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                    RT
                                                </label>
                                                <input
                                                    type="text"
                                                    maxLength={3}
                                                    inputMode="numeric"
                                                    value={reportForm.rt}
                                                    onChange={(e) =>
                                                        setReportForm({
                                                            ...reportForm,
                                                            rt: e.target.value.replace(/\D/g, ''),
                                                        })
                                                    }
                                                    placeholder="001"
                                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                                Catatan Laporan <span className="text-red-500">*</span>
                                            </label>
                                            <textarea
                                                required
                                                rows={3}
                                                value={reportForm.catatan}
                                                onChange={(e) =>
                                                    setReportForm({ ...reportForm, catatan: e.target.value })
                                                }
                                                placeholder="Jelaskan kondisi bidang atau kendala yang ditemukan..."
                                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                                            />
                                        </div>
                                    </div>

                                    {reportFeedback && (
                                        <div
                                            className={`rounded-xl border p-3 text-xs font-medium flex items-center gap-2 ${reportFeedback.type === 'success'
                                                ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                                                : 'bg-red-50 border-red-500 text-red-800'
                                                }`}
                                        >
                                            <i
                                                className={`fa-solid ${reportFeedback.type === 'success'
                                                    ? 'fa-circle-check text-emerald-600'
                                                    : 'fa-circle-xmark text-red-600'
                                                    }`}
                                            />
                                            <span>{reportFeedback.text}</span>
                                        </div>
                                    )}

                                    <div className="flex justify-end gap-2 pt-1">
                                        <button
                                            type="button"
                                            onClick={() => setShowReportModal(false)}
                                            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                        >
                                            Tutup
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submittingReport}
                                            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 px-4 py-2 text-xs font-bold text-white"
                                        >
                                            <i className="fa-solid fa-paper-plane" />
                                            {submittingReport ? 'Mengirim...' : 'Kirim Laporan'}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}
