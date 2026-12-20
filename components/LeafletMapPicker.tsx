'use client';

import React, { useEffect, useRef, useState } from 'react';
import type LType from 'leaflet';

export interface PersilGeoProps {
    persil_id: number;
    nib_bpn: string | null;
    nop_utama: string | null;
    kode_rw: string | null;
    kode_rt: string | null;
    luas_bpn_m2: number | null;
    status_pendataan: string;
    jumlah_pengajuan: number;
}

type BaseLayerType = 'osm' | 'google_streets' | 'google_hybrid';

interface LeafletMapPickerProps {
    lat: number | null;
    lng: number | null;
    gpsLat?: number | null;
    gpsLng?: number | null;
    bbox?: [number, number, number, number] | null;
    geojson?: GeoJSON.FeatureCollection | null;
    heightClass?: string;
    onSelectLocation: (lat: number, lng: number, persil?: PersilGeoProps) => void;
    revealBidang?: boolean;
    revealNib?: boolean;
}

export default function LeafletMapPicker({
    lat,
    lng,
    gpsLat,
    gpsLng,
    bbox,
    geojson,
    heightClass = 'h-72 sm:h-80',
    onSelectLocation,
    revealBidang = false,
    revealNib = false,
}: LeafletMapPickerProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<LType.Map | null>(null);
    const LRef = useRef<typeof LType | null>(null);
    const baseLayerRef = useRef<LType.TileLayer | null>(null);
    const markerRef = useRef<LType.Marker | null>(null);
    const gpsCircleRef = useRef<LType.CircleMarker | null>(null);
    const geoLayerRef = useRef<LType.GeoJSON | null>(null);
    const onSelectRef = useRef(onSelectLocation);
    onSelectRef.current = onSelectLocation;

    const googleMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
    const mapRevealBidang = revealBidang || process.env.NEXT_PUBLIC_BIDANG_REVEAL;
    const nibReveal = revealNib || process.env.NEXT_PUBLIC_NIB_REVEAL;
    const hasGoogleKey = googleMapsKey.trim().length > 0;

    const [mapReady, setMapReady] = useState(false);
    const [baseLayer, setBaseLayer] = useState<BaseLayerType>(
        hasGoogleKey ? 'google_hybrid' : 'osm'
    );
    const selectedLayerRef = useRef<LType.Path | null>(null);

    // Inisialisasi peta Leaflet hanya di browser
    useEffect(() => {
        let active = true;
        async function initMap() {
            if (!containerRef.current || mapRef.current) return;
            const L = (await import('leaflet')).default;
            if (!active || !containerRef.current) return;
            LRef.current = L;

            const defaultCenter: [number, number] =
                lat !== null && lng !== null
                    ? [lat, lng]
                    : bbox
                        ? [(bbox[1] + bbox[3]) / 2, (bbox[0] + bbox[2]) / 2]
                        : [0.9188, 104.455];

            const map = L.map(containerRef.current, {
                center: defaultCenter,
                zoom: lat !== null && lng !== null ? 18 : 16,
                zoomControl: true,
            });

            map.on('click', (e: LType.LeafletMouseEvent) => {
                onSelectRef.current(e.latlng.lat, e.latlng.lng);
            });

            mapRef.current = map;
            setMapReady(true);
            setTimeout(() => map.invalidateSize(), 150);
        }

        initMap();
        return () => {
            active = false;
            setMapReady(false);
            markerRef.current = null;
            gpsCircleRef.current = null;
            geoLayerRef.current = null;
            baseLayerRef.current = null;
            if (mapRef.current) {
                mapRef.current.remove();
                mapRef.current = null;
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Switch Base Layer (OSM vs Google Maps)
    useEffect(() => {
        const map = mapRef.current;
        const L = LRef.current;
        if (!mapReady || !map || !L) return;

        if (baseLayerRef.current) {
            baseLayerRef.current.remove();
            baseLayerRef.current = null;
        }

        let layer: LType.TileLayer;
        if (baseLayer === 'google_streets' && hasGoogleKey) {
            layer = L.tileLayer(
                `https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${encodeURIComponent(googleMapsKey)}`,
                {
                    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
                    attribution: '&copy; Google Maps',
                    maxZoom: 21,
                }
            );
        } else if (baseLayer === 'google_hybrid' && hasGoogleKey) {
            layer = L.tileLayer(
                `https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&key=${encodeURIComponent(googleMapsKey)}`,
                {
                    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
                    attribution: '&copy; Google Satellite',
                    maxZoom: 21,
                }
            );
        } else {
            layer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap contributors',
                maxZoom: 20,
            });
        }

        layer.addTo(map);
        layer.bringToBack();
        baseLayerRef.current = layer;
    }, [baseLayer, hasGoogleKey, googleMapsKey, mapReady]);

    // Update marker lokasi objek pajak (bergantung pada mapReady agar tidak terlewat saat async load)
    useEffect(() => {
        const map = mapRef.current;
        const L = LRef.current;
        if (!mapReady || !map || !L) return;

        if (lat !== null && lng !== null) {
            const icon = L.divIcon({
                className: 'custom-pbb-pin',
                html: `<div style="width:35px;height:35px;border-radius:9999px;background:#a40303;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;"><i class="fa-solid fa-location-dot"></i></div>`,
                iconSize: [35, 35],
                iconAnchor: [14, 14],
            });

            if (!markerRef.current) {
                const marker = L.marker([lat, lng], { draggable: true, icon }).addTo(map);
                marker.on('dragend', () => {
                    const pos = marker.getLatLng();
                    onSelectRef.current(pos.lat, pos.lng);
                });
                markerRef.current = marker;
            } else {
                markerRef.current.setLatLng([lat, lng]);
            }

            map.setView([lat, lng], Math.max(map.getZoom(), 19), { animate: true });
        } else if (markerRef.current) {
            markerRef.current.remove();
            markerRef.current = null;
        }
    }, [lat, lng, mapReady]);

    // Update indikator GPS perangkat (titik biru)
    useEffect(() => {
        const map = mapRef.current;
        const L = LRef.current;
        if (!mapReady || !map || !L) return;

        if (gpsLat !== null && gpsLat !== undefined && gpsLng !== null && gpsLng !== undefined) {
            if (!gpsCircleRef.current) {
                gpsCircleRef.current = L.circleMarker([gpsLat, gpsLng], {
                    radius: 7,
                    color: '#1d4ed8',
                    fillColor: '#3b82f6',
                    fillOpacity: 0.9,
                    weight: 2,
                })
                    .bindTooltip('Lokasi GPS Anda')
                    .addTo(map);
            } else {
                gpsCircleRef.current.setLatLng([gpsLat, gpsLng]);
            }
        } else if (gpsCircleRef.current) {
            gpsCircleRef.current.remove();
            gpsCircleRef.current = null;
        }
    }, [gpsLat, gpsLng, mapReady]);

    // Render poligon persil GeoJSON jika ada
    useEffect(() => {
        const map = mapRef.current;
        const L = LRef.current;
        if (!mapReady || !map || !L) return;

        if (geoLayerRef.current) {
            geoLayerRef.current.remove();
            geoLayerRef.current = null;
            selectedLayerRef.current = null;
        }

        if (
            mapRevealBidang === 'true' &&
            geojson &&
            geojson.features &&
            geojson.features.length > 0
        ) {
            const layer = L.geoJSON(geojson, {
                style: (feature) => {
                    const props = feature?.properties as PersilGeoProps | undefined;
                    const filled =
                        props && (props.jumlah_pengajuan > 0 || props.status_pendataan !== 'belum_terdata');
                    return {
                        color: filled ? '#16a34a' : '#c70f02ff',
                        weight: 1.5,
                        fillColor: filled ? '#22c55e' : '#f87538ff',
                        fillOpacity: filled ? 0.5 : 0.4,
                    };
                },
                onEachFeature: (feature, featureLayer) => {
                    const props = feature.properties as PersilGeoProps;

                    featureLayer.on('click', (ev: LType.LeafletMouseEvent) => {
                        L.DomEvent.stopPropagation(ev);

                        if (selectedLayerRef.current) {
                            layer.resetStyle(selectedLayerRef.current);
                        }

                        const filled = props && (props.jumlah_pengajuan > 0 || props.status_pendataan !== 'belum_terdata');

                        const targetLayer = ev.target as LType.Path;
                        targetLayer.setStyle({
                            color: filled ? '#16a34a' : '#c70f02ff',      // Highlight border (e.g., blue)
                            weight: 3,
                            fillColor: filled ? '#22c55e' : '#f87538ff',  // Highlight fill
                            fillOpacity: 0.7,
                        });
                        targetLayer.bringToFront(); // Ensures the thicker border isn't clipped by neighboring parcels

                        // 3. Save reference & trigger your callback
                        selectedLayerRef.current = targetLayer;
                        onSelectRef.current(ev.latlng.lat, ev.latlng.lng, props);
                    });
                    featureLayer.bindTooltip(
                        nibReveal === 'true'
                            ? `NIB: ${props.nib_bpn || '-'} | RT ${props.kode_rt || '-'} / RW ${props.kode_rw || '-'}`
                            : `RT ${props.kode_rt || '-'} / RW ${props.kode_rw || '-'}`,
                        { sticky: true }
                    );
                },
            }).addTo(map);

            geoLayerRef.current = layer;

            // Optional: Deselect when clicking empty map space
            const handleMapClick = () => {
                if (selectedLayerRef.current && geoLayerRef.current) {
                    geoLayerRef.current.resetStyle(selectedLayerRef.current);
                    selectedLayerRef.current = null;
                }
            };
            map.on('click', handleMapClick);

            return () => {
                map.off('click', handleMapClick);
            };
        }
    }, [geojson, mapReady, mapRevealBidang, nibReveal]);

    // 2. Handle initial auto-zoom separately so clicking a parcel doesn't rebuild the layer
    useEffect(() => {
        const map = mapRef.current;
        const layer = geoLayerRef.current;
        if (!mapReady || !map || !layer) return;

        if (lat === null || lng === null) {
            const bounds = layer.getBounds();
            if (bounds.isValid()) {
                map.fitBounds(bounds, { padding: [20, 20], maxZoom: 18 });
            }
        }
    }, [geojson, lat, lng, mapReady]);


    return (
        <div className="relative w-full">
            <div
                ref={containerRef}
                className={`w-full ${heightClass} rounded-xl border border-slate-300 overflow-hidden z-0`}
            />

            {/* Base Layer Switcher */}
            <div className="absolute top-2.5 right-2.5 z-[400] flex items-center gap-1 rounded-lg bg-white/95 p-1 shadow-md border border-slate-200 backdrop-blur-sm">
                <button
                    type="button"
                    onClick={() => setBaseLayer('osm')}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${baseLayer === 'osm'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                        }`}
                >
                    OSM
                </button>
                {hasGoogleKey && (
                    <>
                        <button
                            type="button"
                            onClick={() => setBaseLayer('google_hybrid')}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${baseLayer === 'google_hybrid'
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                                }`}
                        >
                            Google Satelit
                        </button>
                        <button
                            type="button"
                            onClick={() => setBaseLayer('google_streets')}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${baseLayer === 'google_streets'
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                                }`}
                        >
                            Google Map
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
