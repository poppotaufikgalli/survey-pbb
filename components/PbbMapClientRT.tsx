'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import PersilBottomSheet, { type PersilItem, type PengajuanPayload } from './PersilBottomSheet';

interface WilayahOption {
    kode_wilayah: string;
    kode_kelurahan: string;
    nama_kelurahan: string;
    nama_kecamatan: string;
    bbox?: [number, number, number, number] | null;
}

export interface PbbMapInitialFilter {
    kodeWilayah?: string;
    rw?: string;
    rt?: string;
}

export default function PbbMapClientRT({
    initialFilter,
}: {
    initialFilter?: PbbMapInitialFilter;
}) {
    const mapContainerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);
    const selectedIdRef = useRef<number | string | null>(null);

    const [wilayahList, setWilayahList] = useState<WilayahOption[]>([]);
    // const [selectedWilayah, setSelectedWilayah] = useState<string>('');
    // const [filterRt, setFilterRt] = useState<string>('');
    const [selectedPersil, setSelectedPersil] = useState<PersilItem | null>(null);
    const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
    const [currentZoom, setCurrentZoom] = useState<number>(14);
    const [toast, setToast] = useState<string | null>(null);

    const [selectedWilayah, setSelectedWilayah] = useState<string>(
        initialFilter?.kodeWilayah ?? ''
    );
    const [filterRw, setFilterRw] = useState<string>(initialFilter?.rw ?? '');
    const [filterRt, setFilterRt] = useState<string>(initialFilter?.rt ?? '');

    // Muat daftar kelurahan dari wilayah_administrasi
    useEffect(() => {
        let active = true;
        fetch('/api/wilayah')
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
                if (active && Array.isArray(data?.items)) {
                    setWilayahList(data.items);
                }
            })
            .catch(() => { });
        return () => {
            active = false;
        };
    }, []);

    // Inisialisasi MapLibre GL JS (mobile-first: 100dvh, ringan di GPU HP)
    useEffect(() => {
        if (!mapContainerRef.current || mapRef.current) return;

        if (typeof window !== 'undefined') {
            const ml = maplibregl as unknown as {
                setWorkerUrl?: (url: string) => void;
            };
            ml.setWorkerUrl?.('/maplibre-gl-worker.mjs');
        }

        const tileUrl =
            process.env.NEXT_PUBLIC_TILE_URL ||
            '/tiles/mvt_persil_pbb/{z}/{x}/{y}';

        const map = new maplibregl.Map({
            container: mapContainerRef.current,
            style: {
                version: 8,
                sources: {
                    osm: {
                        type: 'raster',
                        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
                        tileSize: 256,
                        attribution: '© OpenStreetMap contributors',
                    },
                    persil_source: {
                        type: 'vector',
                        tiles: [tileUrl],
                        minzoom: 13,
                        maxzoom: 22,
                        promoteId: 'persil_id',
                    },
                },
                layers: [
                    {
                        id: 'basemap-osm',
                        type: 'raster',
                        source: 'osm',
                    },
                    {
                        id: 'persil-fill',
                        type: 'fill',
                        source: 'persil_source',
                        'source-layer': 'persil_pbb',
                        minzoom: 13,
                        paint: {
                            'fill-color': [
                                'match',
                                ['get', 'status_pendataan'],
                                'terverifikasi', '#16a34a',
                                'menunggu_verifikasi_rt', '#f59e0b',
                                'menunggu_verifikasi_admin', '#0284c7',
                                'konflik_ganda', '#dc2626',
                                'perlu_revisi', '#ea580c',
                                '#94a3b8',
                            ],
                            'fill-opacity': [
                                'case',
                                ['boolean', ['feature-state', 'selected'], false],
                                0.75,
                                0.36,
                            ],
                        },
                    },
                    {
                        id: 'persil-outline',
                        type: 'line',
                        source: 'persil_source',
                        'source-layer': 'persil_pbb',
                        minzoom: 13,
                        paint: {
                            'line-color': [
                                'case',
                                ['boolean', ['feature-state', 'selected'], false],
                                '#0f172a',
                                '#1e293b',
                            ],
                            'line-width': [
                                'case',
                                ['boolean', ['feature-state', 'selected'], false],
                                3.2,
                                1.1,
                            ],
                        },
                    },
                ],
            },
            center: [104.454, 0.916],
            zoom: 14,
            dragRotate: false,
            pitchWithRotate: false,
            touchPitch: false,
        });

        map.addControl(
            new maplibregl.NavigationControl({ showCompass: false, visualizePitch: false }),
            'top-right'
        );

        const geolocate = new maplibregl.GeolocateControl({
            positionOptions: { enableHighAccuracy: true, timeout: 10000 },
            trackUserLocation: true,
            //showUserHeading: true,
        });
        map.addControl(geolocate, 'top-right');

        geolocate.on('geolocate', (pos) => {
            console.log(pos);
            // setGpsCoords({
            //   lat: pos.coords.latitude,
            //   lng: pos.coords.longitude,
            // });
        });

        map.on('zoomend', () => {
            setCurrentZoom(Number(map.getZoom().toFixed(1)));
        });

        map.on('click', 'persil-fill', async (e) => {
            const feature = e.features?.[0];
            if (!feature) return;

            const rawId = feature.id ?? feature.properties?.persil_id;
            if (rawId === undefined || rawId === null) return;

            if (selectedIdRef.current !== null) {
                map.setFeatureState(
                    { source: 'persil_source', sourceLayer: 'persil_pbb', id: selectedIdRef.current },
                    { selected: false }
                );
            }

            selectedIdRef.current = rawId;
            map.setFeatureState(
                { source: 'persil_source', sourceLayer: 'persil_pbb', id: rawId },
                { selected: true }
            );

            const props = feature.properties || {};
            const initialItem: PersilItem = {
                persil_id: rawId,
                nib_bpn: props.nib_bpn ? String(props.nib_bpn) : null,
                nop_utama: props.nop_utama ? String(props.nop_utama) : null,
                status_pendataan: props.status_pendataan ? String(props.status_pendataan) : 'belum_terdata',
                kode_wilayah: props.kode_wilayah ? String(props.kode_wilayah) : null,
                kode_kelurahan: props.kode_kelurahan ? String(props.kode_kelurahan) : null,
                kode_rw: props.kode_rw ? String(props.kode_rw) : null,
                kode_rt: props.kode_rt ? String(props.kode_rt) : null,
                luas_bpn_m2: props.luas_bpn_m2 ? Number(props.luas_bpn_m2) : null,
            };

            setSelectedPersil(initialItem);
            setToast(null);

            // Ambil koordinat GPS perangkat saat persil diketuk
            if (navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                    (pos) =>
                        setGpsCoords({
                            lat: pos.coords.latitude,
                            lng: pos.coords.longitude,
                        }),
                    () => { },
                    { enableHighAccuracy: true, timeout: 8000 }
                );
            }

            // Sinkronkan detail terbaru dari API backend
            try {
                const res = await fetch(`/api/persil/${encodeURIComponent(String(rawId))}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data?.persil) {
                        setSelectedPersil((prev) => ({ ...(prev ?? initialItem), ...data.persil }));
                    }
                }
            } catch {
                // Gunakan data properti dari vector tile bila offline/belum tersedia
            }
        });

        map.on('mouseenter', 'persil-fill', () => {
            map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'persil-fill', () => {
            map.getCanvas().style.cursor = '';
        });

        mapRef.current = map;

        return () => {
            map.remove();
            mapRef.current = null;
        };
    }, []);

    // Terapkan filter kelurahan & RT pada layer vector tile di sisi klien
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        const applyFilter = () => {
            const filters: maplibregl.FilterSpecification[] = [];

            if (selectedWilayah) {
                filters.push(['==', ['get', 'kode_wilayah'], selectedWilayah]);
            }
            if (filterRw.trim()) {
                const rwPadded = filterRw.trim().replace(/\D/g, '').padStart(3, '0');
                filters.push(['==', ['get', 'kode_rw'], rwPadded]);
            }
            if (filterRt.trim()) {
                const rtPadded = filterRt.trim().replace(/\D/g, '').padStart(3, '0');
                filters.push(['==', ['get', 'kode_rt'], rtPadded]);
            }

            // const finalFilter: maplibregl.FilterSpecification | null =
            //     filters.length > 1 ? filters : null;

            // if (map.getLayer('persil-fill')) {
            //     map.setFilter('persil-fill', finalFilter);
            // }
            // if (map.getLayer('persil-outline')) {
            //     map.setFilter('persil-outline', finalFilter);
            // }

            const found = wilayahList.find((w) => w.kode_wilayah === selectedWilayah);
            if (found?.bbox) {
                const [minLng, minLat, maxLng, maxLat] = found.bbox;
                map.fitBounds(
                    [
                        [minLng, minLat],
                        [maxLng, maxLat],
                    ],
                    {
                        padding: { top: 145, bottom: 36, left: 24, right: 24 },
                        duration: 700,
                        maxZoom: 16,
                    }
                );
            }
        };

        if (map.isStyleLoaded()) {
            applyFilter();
        } else {
            map.once('load', applyFilter);
        }
    }, [selectedWilayah, filterRt]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map || !initialFilter?.kodeWilayah) return;

        let active = true;
        const params = new URLSearchParams({
            kode_wilayah: initialFilter.kodeWilayah,
        });
        if (initialFilter.rw) params.set('rw', initialFilter.rw);
        if (initialFilter.rt) params.set('rt', initialFilter.rt);

        const focusBbox = async () => {
            try {
                const res = await fetch(`/api/wilayah/bbox?${params.toString()}`);
                if (!res.ok || !active) return;
                const data = await res.json();
                if (Array.isArray(data?.bbox) && data.bbox.length === 4 && mapRef.current) {
                    const [minLng, minLat, maxLng, maxLat] = data.bbox as [
                        number,
                        number,
                        number,
                        number,
                    ];
                    mapRef.current.fitBounds(
                        [
                            [minLng, minLat],
                            [maxLng, maxLat],
                        ],
                        {
                            padding: { top: 150, bottom: 40, left: 28, right: 28 },
                            duration: 700,
                            maxZoom: 17,
                        }
                    );
                }
            } catch {
                // Abaikan jika gagal mengambil bbox
            }
        };

        if (map.isStyleLoaded()) {
            focusBbox();
        } else {
            map.once('load', focusBbox);
        }

        return () => {
            active = false;
        };
    }, [initialFilter?.kodeWilayah, initialFilter?.rw, initialFilter?.rt]);

    function handleCloseSheet() {
        const map = mapRef.current;
        if (map && selectedIdRef.current !== null) {
            map.setFeatureState(
                { source: 'persil_source', sourceLayer: 'persil_pbb', id: selectedIdRef.current },
                { selected: false }
            );
            selectedIdRef.current = null;
        }
        setSelectedPersil(null);
    }

    async function handleSubmitPengajuan(payload: PengajuanPayload): Promise<{ ok: boolean; message: string }> {
        const body = new FormData();
        body.append('persil_id', String(payload.persil_id));
        body.append('nama_pemilik', payload.nama_pemilik);
        body.append('nik', payload.nik);
        body.append('nop_input', payload.nop_input);
        body.append('nomor_shm', payload.nomor_shm);
        body.append('nib_bpn', payload.nib_bpn);
        body.append('nomor_telp', payload.nomor_telp);
        body.append('kode_rw', payload.kode_rw);
        body.append('kode_rt', payload.kode_rt);

        if (payload.gps) {
            body.append('lat', String(payload.gps.lat));
            body.append('lng', String(payload.gps.lng));
        }
        if (payload.foto_bukti) {
            body.append('foto_bukti', payload.foto_bukti);
        }

        const res = await fetch(`/api/persil/${encodeURIComponent(String(payload.persil_id))}`, {
            method: 'POST',
            body,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            return {
                ok: false,
                message: data?.message || 'Gagal menyimpan data pengajuan.',
            };
        }

        setToast(`Pengajuan Persil #${payload.persil_id} terkirim untuk verifikasi.`);
        return {
            ok: true,
            message: data?.message || 'Data berhasil dikirim dan menunggu verifikasi.',
        };
    }

    return (
        <div className="relative h-[100dvh] w-full overflow-hidden bg-slate-900 select-none">
            <div ref={mapContainerRef} className="h-full w-full" />

            {/* Panel filter atas mobile-first */}
            <div className="absolute top-3 left-3 right-14 z-10 flex flex-col gap-2">
                <div className="rounded-xl bg-slate-950/85 px-3 py-2 text-white shadow-lg backdrop-blur-md">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold tracking-wider text-emerald-400 uppercase">
                            Pendataan PBB Lapangan
                        </span>
                        <span className="text-[11px] text-slate-300">
                            {gpsCoords ? 'GPS Aktif' : `Zoom ${currentZoom}`}
                        </span>
                    </div>
                </div>

                {/* Legenda status ringkas */}
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-[11px] text-slate-200 backdrop-blur-sm">
                    <span className="inline-flex items-center gap-1">
                        <i className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Belum terdata
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <i className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Menunggu RT
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <i className="h-2.5 w-2.5 rounded-full bg-green-600" /> Terverifikasi
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <i className="h-2.5 w-2.5 rounded-full bg-red-600" /> Konflik
                    </span>
                </div>

                {toast && (
                    <div className="rounded-xl bg-emerald-700/95 px-3 py-2 text-xs font-medium text-white shadow-lg">
                        {toast}
                    </div>
                )}
            </div>

            {/* Bottom sheet form pengisian saat persil dipilih */}
            {selectedPersil && (
                <PersilBottomSheet
                    persil={selectedPersil}
                    gpsCoords={gpsCoords}
                    onRefreshGps={() => {
                        if (!navigator.geolocation) return;
                        navigator.geolocation.getCurrentPosition(
                            (pos) => setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
                            () => { },
                            { enableHighAccuracy: true, timeout: 8000 }
                        );
                    }}
                    onClose={handleCloseSheet}
                    onSubmit={handleSubmitPengajuan}
                />
            )}
        </div>
    );
}