import { Client } from 'pg';

// export const runtime = 'nodejs';
// export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const encoder = new TextEncoder();

    let client: Client | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let closed = false;
    let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;

    const cleanup = async () => {
        if (closed) return;

        closed = true;

        if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
        }

        request.signal.removeEventListener('abort', cleanup);

        if (client) {
            client.removeAllListeners();

            try {
                await client.query('UNLISTEN map_data_changed');
            } catch {
                // Koneksi mungkin sudah terputus.
            }

            try {
                await client.end();
            } catch {
                // Abaikan error saat koneksi ditutup.
            }

            client = null;
        }

        controllerRef = null;
    };

    const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
            controllerRef = controller;

            try {
                if (!process.env.DATABASE_URL) {
                    throw new Error('DATABASE_URL belum dikonfigurasi');
                }

                client = new Client({
                    connectionString: process.env.DATABASE_URL,
                    keepAlive: true,
                    connectionTimeoutMillis: 10000,
                });

                await client.connect();

                if (closed) {
                    await client.end();
                    return;
                }

                // Dengarkan notifikasi PostgreSQL.
                await client.query('LISTEN map_data_changed');

                if (closed) {
                    await cleanup();
                    return;
                }

                // Informasi bahwa koneksi SSE berhasil.
                controller.enqueue(
                    encoder.encode(
                        `data: ${JSON.stringify({
                            type: 'connected',
                            message: 'Realtime map connected',
                        })}\n\n`
                    )
                );

                // Terima notifikasi dari PostgreSQL.
                client.on('notification', (notification) => {
                    if (closed || !controllerRef) return;

                    if (notification.channel !== 'map_data_changed') {
                        return;
                    }

                    try {
                        const payload = notification.payload
                            ? JSON.parse(notification.payload)
                            : {};

                        controllerRef.enqueue(
                            encoder.encode(
                                `data: ${JSON.stringify(payload)}\n\n`
                            )
                        );
                    } catch (error) {
                        console.error('SSE notification error:', error);
                    }
                });

                client.on('error', (error) => {
                    console.error('PostgreSQL LISTEN error:', error);

                    if (!closed && controllerRef) {
                        try {
                            controllerRef.error(error);
                        } catch {
                            // Stream mungkin sudah ditutup.
                        }
                    }

                    void cleanup();
                });

                // Heartbeat setiap 20 detik.
                heartbeat = setInterval(() => {
                    if (closed || !controllerRef) return;

                    try {
                        controllerRef.enqueue(
                            encoder.encode(': heartbeat\n\n')
                        );
                    } catch {
                        void cleanup();
                    }
                }, 20000);

            } catch (error) {
                console.error('Map SSE connection error:', error);

                if (!closed) {
                    try {
                        controller.error(error);
                    } catch {
                        // Stream mungkin sudah ditutup.
                    }
                }

                await cleanup();
            }
        },

        async cancel() {
            await cleanup();
        },
    });

    request.signal.addEventListener('abort', cleanup);

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
            'X-Accel-Buffering': 'no',
        },
    });
}