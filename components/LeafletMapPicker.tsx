'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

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
  selectedRw?: string;
  selectedRt?: string;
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
  selectedRw,
  selectedRt,
  heightClass = 'h-72 sm:h-80',
  onSelectLocation,
  revealBidang = false,
  revealNib = false,
}: LeafletMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const gpsMarkerRef = useRef<maplibregl.Marker | null>(null);
  const selectedFeatureIdRef = useRef<string | number | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;

  const googleMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const hasGoogleKey = googleMapsKey.trim().length > 0;
  const mapRevealBidang =
    revealBidang || process.env.NEXT_PUBLIC_BIDANG_REVEAL === 'true';
  const nibReveal =
    revealNib || process.env.NEXT_PUBLIC_NIB_REVEAL === 'true';
  const tileUrl =
    process.env.NEXT_PUBLIC_TILE_URL || '/tiles/mvt_persil_pbb/{z}/{x}/{y}';

  const [mapReady, setMapReady] = useState(false);
  const [baseLayer, setBaseLayer] = useState<BaseLayerType>(
    hasGoogleKey ? 'google_hybrid' : 'osm'
  );

  // Inisialisasi MapLibre GL dengan Martin MVT Vector Tile Service
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    if (typeof window !== 'undefined') {
      const ml = maplibregl as unknown as { setWorkerUrl?: (url: string) => void };
      ml.setWorkerUrl?.('/maplibre-gl-worker.mjs');
    }

    const defaultCenter: [number, number] =
      lat !== null && lng !== null
        ? [lng, lat]
        : bbox
          ? [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2]
          : [104.455, 0.9188];

    const googleKeyParam = encodeURIComponent(googleMapsKey);
    const sources: Record<string, maplibregl.SourceSpecification> = {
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
    };

    const layers: maplibregl.LayerSpecification[] = [
      {
        id: 'basemap-osm',
        type: 'raster',
        source: 'osm',
        layout: {
          visibility: baseLayer === 'osm' ? 'visible' : 'none',
        },
      },
    ];

    if (hasGoogleKey) {
      sources.google_streets = {
        type: 'raster',
        tiles: [
          `https://mt0.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${googleKeyParam}`,
          `https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${googleKeyParam}`,
          `https://mt2.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${googleKeyParam}`,
          `https://mt3.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${googleKeyParam}`,
        ],
        tileSize: 256,
        attribution: '© Google Maps',
      };
      sources.google_hybrid = {
        type: 'raster',
        tiles: [
          `https://mt0.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&key=${googleKeyParam}`,
          `https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&key=${googleKeyParam}`,
          `https://mt2.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&key=${googleKeyParam}`,
          `https://mt3.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&key=${googleKeyParam}`,
        ],
        tileSize: 256,
        attribution: '© Google Satellite',
      };

      layers.push(
        {
          id: 'basemap-google-streets',
          type: 'raster',
          source: 'google_streets',
          layout: {
            visibility: baseLayer === 'google_streets' ? 'visible' : 'none',
          },
        },
        {
          id: 'basemap-google-hybrid',
          type: 'raster',
          source: 'google_hybrid',
          layout: {
            visibility: baseLayer === 'google_hybrid' ? 'visible' : 'none',
          },
        }
      );
    }

    layers.push(
      {
        id: 'persil-fill',
        type: 'fill',
        source: 'persil_source',
        'source-layer': 'persil_pbb',
        minzoom: 13,
        layout: {
          visibility: mapRevealBidang ? 'visible' : 'none',
        },
        paint: {
          'fill-color': [
            'match',
            ['get', 'status_pendataan'],
            'belum_terdata',
            '#f87538',
            '#22c55e',
          ],
          'fill-opacity': [
            'case',
            ['boolean', ['feature-state', 'selected'], false],
            0.7,
            0.4,
          ],
        },
      },
      {
        id: 'persil-line',
        type: 'line',
        source: 'persil_source',
        'source-layer': 'persil_pbb',
        minzoom: 13,
        layout: {
          visibility: mapRevealBidang ? 'visible' : 'none',
        },
        paint: {
          'line-color': [
            'case',
            ['boolean', ['feature-state', 'selected'], false],
            '#1d4ed8',
            [
              'match',
              ['get', 'status_pendataan'],
              'belum_terdata',
              '#c70f02',
              '#16a34a',
            ],
          ],
          'line-width': [
            'case',
            ['boolean', ['feature-state', 'selected'], false],
            2.5,
            1.2,
          ],
        },
      }
    );

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources,
        layers,
      },
      center: defaultCenter,
      zoom: lat !== null && lng !== null ? 18 : 16,
      maxZoom: 21,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-left');

    const hoverPopup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });

    map.on('load', () => {
      if (bbox && (lat === null || lng === null)) {
        map.fitBounds(
          [
            [bbox[0], bbox[1]],
            [bbox[2], bbox[3]],
          ],
          { padding: 20, maxZoom: 18 }
        );
      }
      setMapReady(true);
      setTimeout(() => map.resize(), 100);
    });

    map.on('mousemove', 'persil-fill', (e) => {
      if (!mapRevealBidang) return;
      map.getCanvas().style.cursor = 'pointer';
      const props = e.features?.[0]?.properties as Record<string, unknown> | undefined;
      if (!props) return;
      const rw = String(props.kode_rw ?? '-');
      const rt = String(props.kode_rt ?? '-');
      const nib = String(props.nib_bpn ?? '-');
      const label = nibReveal
        ? `NIB: ${nib} | RT ${rt} / RW ${rw}`
        : `RT ${rt} / RW ${rw}`;
      hoverPopup.setLngLat(e.lngLat).setHTML(`<div style="font-size:11px;font-weight:600;color:#0f172a">${label}</div>`).addTo(map);
    });

    map.on('mouseleave', 'persil-fill', () => {
      map.getCanvas().style.cursor = '';
      hoverPopup.remove();
    });

    map.on('click', (e) => {
      const features = mapRevealBidang
        ? map.queryRenderedFeatures(e.point, { layers: ['persil-fill'] })
        : [];
      const feature = features[0];

      if (selectedFeatureIdRef.current !== null) {
        map.setFeatureState(
          {
            source: 'persil_source',
            sourceLayer: 'persil_pbb',
            id: selectedFeatureIdRef.current,
          },
          { selected: false }
        );
        selectedFeatureIdRef.current = null;
      }

      if (feature) {
        const props = (feature.properties || {}) as Record<string, unknown>;
        const rawId = feature.id ?? props.persil_id;
        if (rawId !== undefined && rawId !== null) {
          selectedFeatureIdRef.current = rawId as string | number;
          map.setFeatureState(
            {
              source: 'persil_source',
              sourceLayer: 'persil_pbb',
              id: selectedFeatureIdRef.current,
            },
            { selected: true }
          );
        }

        const persilProps: PersilGeoProps = {
          persil_id: Number(props.persil_id ?? rawId ?? 0),
          nib_bpn: (props.nib_bpn as string) ?? null,
          nop_utama: (props.nop_utama as string) ?? null,
          kode_rw: (props.kode_rw as string) ?? null,
          kode_rt: (props.kode_rt as string) ?? null,
          luas_bpn_m2:
            props.luas_bpn_m2 !== undefined && props.luas_bpn_m2 !== null
              ? Number(props.luas_bpn_m2)
              : null,
          status_pendataan: String(props.status_pendataan ?? 'belum_terdata'),
          jumlah_pengajuan: Number(props.jumlah_pengajuan ?? 0),
        };
        onSelectRef.current(e.lngLat.lat, e.lngLat.lng, persilProps);
      } else {
        onSelectRef.current(e.lngLat.lat, e.lngLat.lng);
      }
    });

    mapRef.current = map;

    return () => {
      setMapReady(false);
      hoverPopup.remove();
      markerRef.current?.remove();
      markerRef.current = null;
      gpsMarkerRef.current?.remove();
      gpsMarkerRef.current = null;
      selectedFeatureIdRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Base Layer (OSM vs Google Maps)
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    if (map.getLayer('basemap-osm')) {
      map.setLayoutProperty(
        'basemap-osm',
        'visibility',
        baseLayer === 'osm' ? 'visible' : 'none'
      );
    }
    if (map.getLayer('basemap-google-streets')) {
      map.setLayoutProperty(
        'basemap-google-streets',
        'visibility',
        baseLayer === 'google_streets' ? 'visible' : 'none'
      );
    }
    if (map.getLayer('basemap-google-hybrid')) {
      map.setLayoutProperty(
        'basemap-google-hybrid',
        'visibility',
        baseLayer === 'google_hybrid' ? 'visible' : 'none'
      );
    }
  }, [baseLayer, mapReady]);

  // Filter vector tile layer berdasarkan RW/RT & visibility revealBidang
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const vis = mapRevealBidang ? 'visible' : 'none';
    if (map.getLayer('persil-fill')) {
      map.setLayoutProperty('persil-fill', 'visibility', vis);
    }
    if (map.getLayer('persil-line')) {
      map.setLayoutProperty('persil-line', 'visibility', vis);
    }

    const filters: maplibregl.FilterSpecification[] = [];
    if (selectedRw && selectedRw.trim() !== '') {
      filters.push(['==', ['get', 'kode_rw'], selectedRw.trim().padStart(3, '0')]);
    }
    if (selectedRt && selectedRt.trim() !== '') {
      filters.push(['==', ['get', 'kode_rt'], selectedRt.trim().padStart(3, '0')]);
    }

    const combinedFilter: maplibregl.FilterSpecification | null =
      filters.length > 0
        ? (['all', ...filters] as maplibregl.FilterSpecification)
        : null;

    if (map.getLayer('persil-fill')) {
      map.setFilter('persil-fill', combinedFilter);
    }
    if (map.getLayer('persil-line')) {
      map.setFilter('persil-line', combinedFilter);
    }
  }, [mapReady, mapRevealBidang, selectedRw, selectedRt]);

  // Update marker lokasi objek pajak
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    if (lat !== null && lng !== null) {
      if (!markerRef.current) {
        const el = document.createElement('div');
        el.innerHTML =
          '<div style="width:32px;height:32px;border-radius:9999px;background:#a40303;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;cursor:grab;"><i class="fa-solid fa-location-dot"></i></div>';

        const marker = new maplibregl.Marker({ element: el, draggable: true })
          .setLngLat([lng, lat])
          .addTo(map);

        marker.on('dragend', () => {
          const pos = marker.getLngLat();
          onSelectRef.current(pos.lat, pos.lng);
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLngLat([lng, lat]);
      }

      map.flyTo({
        center: [lng, lat],
        zoom: Math.max(map.getZoom(), 18.5),
        duration: 450,
      });
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
  }, [lat, lng, mapReady]);

  // Update indikator GPS perangkat (titik biru)
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    if (
      gpsLat !== null &&
      gpsLat !== undefined &&
      gpsLng !== null &&
      gpsLng !== undefined
    ) {
      if (!gpsMarkerRef.current) {
        const el = document.createElement('div');
        el.title = 'Lokasi GPS Anda';
        el.style.cssText =
          'width:14px;height:14px;border-radius:9999px;background:#3b82f6;border:2.5px solid #ffffff;box-shadow:0 0 0 3px rgba(59,130,246,0.35);';
        gpsMarkerRef.current = new maplibregl.Marker({ element: el })
          .setLngLat([gpsLng, gpsLat])
          .addTo(map);
      } else {
        gpsMarkerRef.current.setLngLat([gpsLng, gpsLat]);
      }
    } else if (gpsMarkerRef.current) {
      gpsMarkerRef.current.remove();
      gpsMarkerRef.current = null;
    }
  }, [gpsLat, gpsLng, mapReady]);

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        className={`w-full ${heightClass} rounded-xl border border-slate-300 overflow-hidden z-0`}
      />

      {/* Base Layer Switcher */}
      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 rounded-lg bg-white/95 p-1 shadow-md border border-slate-200 backdrop-blur-sm">
        <button
          type="button"
          onClick={() => setBaseLayer('osm')}
          className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
            baseLayer === 'osm'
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
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                baseLayer === 'google_hybrid'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              Google Satelit
            </button>
            <button
              type="button"
              onClick={() => setBaseLayer('google_streets')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                baseLayer === 'google_streets'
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
