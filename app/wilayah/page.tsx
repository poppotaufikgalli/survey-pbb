import React from 'react';
import WilayahPickerClient from '@/components/WilayahPickerClient';

export default function WilayahIndexPage() {
    return (
        <main className="min-h-[100dvh] bg-slate-950 px-4 py-6 text-white">
            <div className="mx-auto max-w-xl">
                <h1 className="text-lg font-bold text-emerald-400">
                    Pemilihan Wilayah Pendataan PBB
                </h1>
                <p className="mt-1 text-xs text-slate-300">
                    Pilih Kelurahan, RW, dan RT untuk membuka peta atau membuat tautan akses RT.
                </p>
                <div className="mt-4">
                    <WilayahPickerClient />
                </div>
            </div>
        </main>
    );
}