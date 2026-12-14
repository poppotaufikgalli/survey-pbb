import { NextRequest, NextResponse } from 'next/server';
import { encodeWilayahKode } from '@/lib/wilayah-token';

export async function POST(req: NextRequest) {
    try {
        const body = (await req.json()) as {
            kode_wilayah?: string;
            rw?: string;
            rt?: string;
        };

        const kodeWilayah = (body.kode_wilayah || '').trim();
        if (!kodeWilayah) {
            return NextResponse.json(
                { message: 'kode_wilayah wajib diisi.' },
                { status: 400 }
            );
        }

        const kode = encodeWilayahKode({
            kode_wilayah: kodeWilayah,
            rw: body.rw ?? '',
            rt: body.rt ?? '',
        });

        return NextResponse.json({
            kode,
            path: `/wilayah/${kode}`,
        });
    } catch (error) {
        console.error('[POST /api/wilayah/kode] Error:', error);
        return NextResponse.json(
            { message: 'Gagal membuat kode wilayah.' },
            { status: 500 }
        );
    }
}