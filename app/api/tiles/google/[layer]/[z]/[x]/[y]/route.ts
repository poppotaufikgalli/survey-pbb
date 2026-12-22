// app/api/tiles/google/[layer]/[z]/[x]/[y]/route.ts
import { NextRequest, NextResponse } from 'next/server';

const LOCAL_ORIGIN_REGEX = /^http:\/\/(localhost|127\.0\.0\.1|surlveypbb\.tanjungpinangkota\.go\.id)(:\d+)?$/;

function getCorsHeaders(origin: string | null) {
    const headers: Record<string, string> = {
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Vary': 'Origin', // Tells caches that the response varies by Origin
    };

    if (origin && LOCAL_ORIGIN_REGEX.test(origin)) {
        headers['Access-Control-Allow-Origin'] = origin;
    }

    return headers;
}

const LYRS_MAP: Record<string, string> = {
    streets: 'm',
    hybrid: 'y',
};

// 1. Handle preflight OPTIONS requests
export async function OPTIONS(request: NextRequest) {
    const origin = request.headers.get('origin');
    return new NextResponse(null, {
        status: 204,
        headers: getCorsHeaders(request.headers.get('origin')),
    });
}

export async function GET(
    req: NextRequest,
    context: { params: Promise<{ layer: string; z: string; x: string; y: string }> }
) {
    const origin = req.headers.get('origin');

    // Block cross-origin requests from non-local origins
    if (origin && !LOCAL_ORIGIN_REGEX.test(origin)) {
        return NextResponse.json(
            { error: 'CORS origin not allowed' },
            { status: 403 }
        );
    }

    const apiKey = process.env.GOOGLE_MAPS_API_KEY; // TANPA NEXT_PUBLIC_
    if (!apiKey) {
        return NextResponse.json({ error: 'Key belum dikonfigurasi' }, { status: 500 });
    }

    const { layer, z, x, y } = await context.params;
    const lyrs = LYRS_MAP[layer];

    if (!lyrs) {
        return NextResponse.json({
            error: 'Layer tidak valid',
        }, { status: 400 });
    }

    // Validasi sederhana koordinat tile
    if (![z, x, y].every((n) => /^\d+$/.test(n))) {
        return NextResponse.json({ error: 'Koordinat tile tidak valid', z: z, x: x, y: y }, { status: 400 });
    }

    const upstreamUrl = `https://mt1.google.com/vt/lyrs=${lyrs}&x=${x}&y=${y}&z=${z}&key=${encodeURIComponent(apiKey)}`;

    const upstream = await fetch(upstreamUrl, {
        headers: {
            'User-Agent': req.headers.get('user-agent') ?? 'WebGIS-Proxy',
        },
        cache: 'no-store',
    });

    if (!upstream.ok) {
        return new NextResponse(null, { status: upstream.status });
    }

    const buffer = await upstream.arrayBuffer();
    return new NextResponse(buffer, {
        status: 200,
        headers: getCorsHeaders(origin),
    });
}