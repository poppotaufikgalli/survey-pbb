'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { encodeWilayahKode } from '@/lib/wilayah-token';

interface WilayahItem {
    kode_wilayah: string;
    kode_kelurahan: string;
    nama_kelurahan: string;
    nama_kecamatan: string;
}

interface RtEntry {
    rw: string;
    rt: string;
    jumlah_persil: number;
}

export default function WilayahPickerClient() {
    const router = useRouter();
    const [wilayahList, setWilayahList] = useState<WilayahItem[]>([]);
    const [kodeWilayah, setKodeWilayah] = useState('');
    const [rtEntries, setRtEntries] = useState<RtEntry[]>([]);
    const [selectedRw, setSelectedRw] = useState('');
    const [selectedRt, setSelectedRt] = useState('');
    const [generatedKode, setGeneratedKode] = useState('');
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        fetch('/api/wilayah')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (Array.isArray(d?.items)) setWilayahList(d.items);
            })
            .catch(() => { });
    }, []);

    useEffect(() => {
        setSelectedRw('');
        setSelectedRt('');
        setGeneratedKode('');
        if (!kodeWilayah) {
            setRtEntries([]);
            return;
        }
        fetch(`/api/wilayah/rt?kode_wilayah=${encodeURIComponent(kodeWilayah)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (Array.isArray(d?.items)) setRtEntries(d.items);
            })
            .catch(() => { });
    }, [kodeWilayah]);

    const rwOptions = useMemo(() => {
        const set = new Set<string>();
        for (const item of rtEntries) {
            if (item.rw) set.add(item.rw);
        }
        return Array.from(set).sort();
    }, [rtEntries]);

    const rtOptions = useMemo(() => {
        return rtEntries.filter((item) => (!selectedRw || item.rw === selectedRw) && item.rt);
    }, [rtEntries, selectedRw]);

    async function requestKodeWilayah(): Promise<string> {
        if (!kodeWilayah) return '';
        const res = await fetch('/api/wilayah/kode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                kode_wilayah: kodeWilayah,
                rw: selectedRw,
                rt: selectedRt,
            }),
        });
        if (!res.ok) return '';
        const data = (await res.json()) as { kode?: string };
        const kode = data?.kode ?? '';
        setGeneratedKode(kode);
        setCopied(false);
        return kode;
    }

    async function handleBuatKode() {
        await requestKodeWilayah();
    }

    async function handleBukaPeta() {
        const kode = await requestKodeWilayah();
        if (kode) {
            router.push(`/wilayah/${encodeURIComponent(kode)}`);
        }
    }

    async function handleSalinLink() {
        const kode = generatedKode || (await requestKodeWilayah());
        if (!kode) return;
        const fullUrl = `${window.location.origin}/wilayah/${kode}`;
        try {
            await navigator.clipboard.writeText(fullUrl);
            setCopied(true);
        } catch {
            setCopied(false);
        }
    }

    return (
        <div className="space-y-4 rounded-2xl bg-slate-900 p-4 ring-1 ring-slate-800">
            <div>
                <label className="block text-xs font-medium text-slate-300">Kelurahan</label>
                <select
                    value={kodeWilayah}
                    onChange={(e) => setKodeWilayah(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-slate-800 px-3 py-2.5 text-sm text-white ring-1 ring-slate-700 focus:ring-emerald-400 focus:outline-none"
                >
                    <option value="">-- Pilih Kelurahan --</option>
                    {wilayahList.map((w) => (
                        <option key={w.kode_wilayah} value={w.kode_wilayah}>
                            [{w.nama_kecamatan}] {w.nama_kelurahan}
                        </option>
                    ))}
                </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className="block text-xs font-medium text-slate-300">RW</label>
                    <select
                        value={selectedRw}
                        onChange={(e) => {
                            setSelectedRw(e.target.value);
                            setSelectedRt('');
                            setGeneratedKode('');
                        }}
                        disabled={!kodeWilayah}
                        className="mt-1 w-full rounded-xl bg-slate-800 px-3 py-2.5 text-sm text-white ring-1 ring-slate-700 disabled:opacity-50 focus:ring-emerald-400 focus:outline-none"
                    >
                        <option value="">Semua RW</option>
                        {rwOptions.map((rw) => (
                            <option key={rw} value={rw}>
                                RW {rw}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-medium text-slate-300">RT</label>
                    <select
                        value={selectedRt}
                        onChange={(e) => {
                            setSelectedRt(e.target.value);
                            setGeneratedKode('');
                        }}
                        disabled={!kodeWilayah}
                        className="mt-1 w-full rounded-xl bg-slate-800 px-3 py-2.5 text-sm text-white ring-1 ring-slate-700 disabled:opacity-50 focus:ring-emerald-400 focus:outline-none"
                    >
                        <option value="">Semua RT</option>
                        {rtOptions.map((entry) => (
                            <option key={`${entry.rw}-${entry.rt}`} value={entry.rt}>
                                RT {entry.rt} ({entry.jumlah_persil} persil)
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
                <button
                    type="button"
                    onClick={handleBukaPeta}
                    disabled={!kodeWilayah}
                    className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                    Buka Peta Wilayah
                </button>
                <button
                    type="button"
                    onClick={handleBuatKode}
                    disabled={!kodeWilayah}
                    className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700 disabled:opacity-40"
                >
                    Generate Kode
                </button>
            </div>

            {generatedKode && (
                <div className="space-y-2 rounded-xl bg-slate-950 p-3 ring-1 ring-slate-800">
                    <div className="text-[11px] text-slate-400">Tautan Distribusi RT</div>
                    <div className="break-all font-mono text-xs text-emerald-300">
                        /wilayah/{generatedKode}
                    </div>
                    <button
                        type="button"
                        onClick={handleSalinLink}
                        className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                    >
                        {copied ? 'Link Tersalin' : 'Salin Link Lengkap'}
                    </button>
                </div>
            )}
        </div>
    );
}