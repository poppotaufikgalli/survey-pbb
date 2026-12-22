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

// 1. Handle preflight OPTIONS requests
export async function OPTIONS(request: NextRequest) {
    const origin = request.headers.get('origin');
    return new NextResponse(null, {
        status: 204,
        headers: getCorsHeaders(request.headers.get('origin')),
    });
}

// 2. Handle your actual request (e.g., GET or POST)
export async function GET(request: NextRequest) {
    const origin = request.headers.get('origin');

    // Block cross-origin requests from non-local origins
    if (origin && !LOCAL_ORIGIN_REGEX.test(origin)) {
        return NextResponse.json(
            { error: 'CORS origin not allowed' },
            { status: 403 }
        );
    }

    const hasKey = Boolean(process.env.GOOGLE_MAPS_API_KEY);

    return NextResponse.json(
        { hasKey },
        { status: 200, headers: getCorsHeaders(origin) }
    );
}