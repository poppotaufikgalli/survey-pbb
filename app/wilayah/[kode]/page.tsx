import React, { Suspense } from 'react';
import Link from 'next/link';
import PbbMapClientRT from '@/components/PbbMapClientRT';
import { decodeWilayahKode } from '@/lib/wilayah-token';

interface WilayahKodePageProps {
    params: Promise<{
        kode: string;
    }>;
}

function WilayahFallback() {
    return (
        <div className="flex h-[100dvh] w-full items-center justify-center bg-slate-950 text-xs font-medium text-slate-300">
            Memuat wilayah persil PBB...
        </div>
    );
}

async function WilayahKodeContent({ params }: WilayahKodePageProps) {
    const { kode } = await params;
    const target = decodeWilayahKode(decodeURIComponent(kode));

    console.log("target", target)

    if (!target) {
        return (
            <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-slate-950 px-4 text-center text-white">
                <p className="text-sm font-semibold text-rose-400">
                    Kode tautan wilayah tidak valid atau telah diubah.
                </p>
                <Link
                    href="/wilayah"
                    className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                >
                    Kembali ke Pemilihan Wilayah
                </Link>
            </main>
        );
    }

    return (
        <main className="h-[100dvh] w-full overflow-hidden">
            <PbbMapClientRT
                initialFilter={{
                    kodeWilayah: target.kode_wilayah,
                    rw: target.rw,
                    rt: target.rt,
                }}
            />
        </main>
    );
}

export default function WilayahKodePage({ params }: WilayahKodePageProps) {
    return (
        <Suspense fallback={<WilayahFallback />}>
            <WilayahKodeContent params={params} />
        </Suspense>
    );
}