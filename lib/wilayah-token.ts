import crypto from 'node:crypto';

export interface WilayahTarget {
    kode_wilayah: string;
    rw: string;
    rt: string;
}

function getSecret(): string {
    return process.env.WILAYAH_LINK_SECRET || 'dev-only-change-wilayah-link-secret';
}

function normalize3(val?: string): string {
    if (!val) return '';
    const digits = val.replace(/\D/g, '');
    return digits ? digits.padStart(3, '0') : val.trim();
}

function toBase64Url(input: string | Buffer): string {
    const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
    return buf
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');
}

function fromBase64Url(base64url: string): Buffer {
    const padded = base64url
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(base64url.length / 4) * 4, '=');
    return Buffer.from(padded, 'base64');
}

export function encodeWilayahKode(target: WilayahTarget): string {
    const payload = JSON.stringify({
        w: target.kode_wilayah.trim(),
        rw: normalize3(target.rw),
        rt: normalize3(target.rt),
    });
    const body = toBase64Url(payload);
    const sig = toBase64Url(
        crypto.createHmac('sha256', getSecret()).update(body).digest()
    );

    return `${body}.${sig}`;
}

export function decodeWilayahKode(kode: string): WilayahTarget | null {
    const clean = kode.trim();
    if (!clean || !clean.includes('.')) {
        console.warn('[decodeWilayahKode] Gagal: tidak ada pemisah titik.');
        return null;
    }

    const parts = clean.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
        console.warn('[decodeWilayahKode] Gagal: format body.sig tidak valid.');
        return null;
    }

    const [body, sig] = parts;
    const expectedSig = toBase64Url(
        crypto.createHmac('sha256', getSecret()).update(body).digest()
    );

    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        console.warn('[decodeWilayahKode] Gagal: HMAC signature tidak cocok.');
        return null;
    }

    try {
        const rawJson = fromBase64Url(body).toString('utf8');
        const parsed = JSON.parse(rawJson) as {
            w?: unknown;
            rw?: unknown;
            rt?: unknown;
        };

        if (typeof parsed.w !== 'string' || !parsed.w.trim()) {
            console.warn('[decodeWilayahKode] Gagal: properti w kosong atau bukan string.');
            return null;
        }

        return {
            kode_wilayah: parsed.w.trim(),
            rw: typeof parsed.rw === 'string' ? normalize3(parsed.rw) : '',
            rt: typeof parsed.rt === 'string' ? normalize3(parsed.rt) : '',
        };
    } catch (err) {
        console.warn('[decodeWilayahKode] Gagal: JSON.parse error:', err);
        return null;
    }
}