'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export interface AdminMapPoint {
  id: number;
  persil_id: number | null;
  nop_input: string;
  nomor_nib: string | null;
  nama_pemilik: string;
  kode_rw: string | null;
  kode_rt: string | null;
  status_verifikasi: string;
  lat: number;
  lng: number;
}

type BaseLayerType = 'osm' | 'google_streets' | 'google_hybrid';

interface AdminMapViewProps {
  geojson: GeoJSON.FeatureCollection | null;
  points: AdminMapPoint[];
  onSelectPoint?: (id: number) => void;
}

function collectBoundsFromCoords(
  coords: unknown,
  bounds: maplibregl.LngLatBounds
): void {
  if (!Array.isArray(coords) || coords.length === 0) return;
  if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    bounds.extend([coords[0], coords[1]]);
    return;
  }
  for (const child of coords) {
    collectBoundsFromCoords(child, bounds);
  }
}

export default function AdminMapView({
  geojson,
  points,
  onSelectPoint,
}: AdminMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const onSelectPointRef = useRef(onSelectPoint);
  onSelectPointRef.current = onSelectPoint;

  const googleMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const hasGoogleKey = googleMapsKey.trim().length > 0;
  const tileUrl =
    process.env.NEXT_PUBLIC_TILE_URL || '/tiles/mvt_persil_pbb/{z}/{x}/{y}';

  const [mapReady, setMapReady] = useState(false);
  const [baseLayer, setBaseLayer] = useState<BaseLayerType>(
    hasGoogleKey ? 'google_streets' : 'osm'
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    if (typeof window !== 'undefined') {
      const ml = maplibregl as unknown as { setWorkerUrl?: (url: string) => void };
      ml.setWorkerUrl?.('/maplibre-gl-worker.mjs');
    }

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
      points_source: {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [],
        },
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
        paint: {
          'fill-color': [
            'match',
            ['get', 'status_pendataan'],
            'belum_terdata',
            '#f87171',
            '#22c55e',
          ],
          'fill-opacity': [
            'match',
            ['get', 'status_pendataan'],
            'belum_terdata',
            0.28,
            0.55,
          ],
        },
      },
      {
        id: 'persil-line',
        type: 'line',
        source: 'persil_source',
        'source-layer': 'persil_pbb',
        minzoom: 13,
        paint: {
          'line-color': [
            'match',
            ['get', 'status_pendataan'],
            'belum_terdata',
            '#dc2626',
            '#15803d',
          ],
          'line-width': [
            'match',
            ['get', 'status_pendataan'],
            'belum_terdata',
            1.2,
            2,
          ],
        },
      },
      {
        id: 'pengajuan-points',
        type: 'circle',
        source: 'points_source',
        paint: {
          'circle-radius': 6,
          'circle-color': '#10b981',
          'circle-stroke-color': '#064e3b',
          'circle-stroke-width': 2,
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
      center: [104.455, 0.9188],
      zoom: 16,
      maxZoom: 21,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-left');

    const hoverPopup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 10,
    });

    const clickPopup = new maplibregl.Popup({
      closeButton: true,
      closeOnClick: true,
      offset: 10,
    });

    map.on('load', () => {
      setMapReady(true);
      setTimeout(() => map.resize(), 100);
    });

    map.on('mousemove', 'persil-fill', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const p = e.features?.[0]?.properties as Record<string, unknown> | undefined;
      if (!p) return;
      const statusPendataan = String(p.status_pendataan ?? 'belum_terdata');
      const statusLabel = statusPendataan !== 'belum_terdata' ? 'Sudah Diisi' : 'Belum Diisi';
      hoverPopup
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-size:11px;font-weight:600;color:#0f172a">RW ${p.kode_rw ?? '-'} / RT ${p.kode_rt ?? '-'} · ${statusLabel}</div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'persil-fill', () => {
      map.getCanvas().style.cursor = '';
      hoverPopup.remove();
    });

    map.on('click', 'persil-fill', (e) => {
      const pointHits = map.queryRenderedFeatures(e.point, {
        layers: ['pengajuan-points'],
      });
      if (pointHits.length > 0) return;

      const f = e.features?.[0];
      if (!f) return;
      const p = (f.properties || {}) as Record<string, unknown>;
      const statusPendataan = String(p.status_pendataan ?? 'belum_terdata');
      const statusLabel = statusPendataan !== 'belum_terdata' ? 'Sudah Diisi' : 'Belum Diisi';
      const persilId = p.persil_id ?? f.id ?? '-';

      clickPopup
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-size:12px;line-height:1.5;color:#0f172a">
            <div><strong>Persil #${persilId}</strong> (${statusLabel})</div>
            <div>RW ${p.kode_rw ?? '-'} / RT ${p.kode_rt ?? '-'}</div>
            <div>NIB: <strong>${p.nib_bpn ?? '-'}</strong></div>
            <div>Luas: ${p.luas_bpn_m2 ? `${p.luas_bpn_m2} m²` : '-'}</div>
            <div>Status: ${statusPendataan}</div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseenter', 'pengajuan-points', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const p = e.features?.[0]?.properties as Record<string, unknown> | undefined;
      if (!p) return;
      hoverPopup
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-size:11px;font-weight:600;color:#0f172a">${p.nama_pemilik ?? '-'} (NOP: ${p.nop_input ?? '-'})</div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'pengajuan-points', () => {
      map.getCanvas().style.cursor = '';
      hoverPopup.remove();
    });

    map.on('click', 'pengajuan-points', (e) => {
      const p = e.features?.[0]?.properties as Record<string, unknown> | undefined;
      const id = Number(p?.id);
      if (Number.isFinite(id) && onSelectPointRef.current) {
        onSelectPointRef.current(id);
      }
    });

    mapRef.current = map;

    return () => {
      setMapReady(false);
      hoverPopup.remove();
      clickPopup.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Base layer switcher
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

  // Terapkan filter RW/RT dari scope geojson pada Martin MVT layer & zoom ke bounds wilayah
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const rwSet = new Set<string>();
    const rtSet = new Set<string>();
    const bounds = new maplibregl.LngLatBounds();

    if (geojson && geojson.features && geojson.features.length > 0) {
      for (const feat of geojson.features) {
        const props = (feat.properties || {}) as Record<string, unknown>;
        if (props.kode_rw) rwSet.add(String(props.kode_rw));
        if (props.kode_rt) rtSet.add(String(props.kode_rt));
        const geom = feat.geometry as { coordinates?: unknown } | null;
        if (geom?.coordinates) {
          collectBoundsFromCoords(geom.coordinates, bounds);
        }
      }
    }

    const filters: maplibregl.FilterSpecification[] = [];
    if (rwSet.size === 1) {
      filters.push(['==', ['get', 'kode_rw'], Array.from(rwSet)[0]]);
    }
    if (rtSet.size === 1) {
      filters.push(['==', ['get', 'kode_rt'], Array.from(rtSet)[0]]);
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

    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { padding: 28, maxZoom: 18 });
    }
  }, [geojson, mapReady]);

  // Update titik lokasi pengajuan yang masuk
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const src = map.getSource('points_source') as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!src) return;

    src.setData({
      type: 'FeatureCollection',
      features: points.map((pt) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [pt.lng, pt.lat],
        },
        properties: {
          id: pt.id,
          persil_id: pt.persil_id,
          nop_input: pt.nop_input,
          nomor_nib: pt.nomor_nib,
          nama_pemilik: pt.nama_pemilik,
          kode_rw: pt.kode_rw,
          kode_rt: pt.kode_rt,
          status_verifikasi: pt.status_verifikasi,
        },
      })),
    });
  }, [points, mapReady]);

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        className="w-full h-[65vh] min-h-[420px] rounded-2xl border border-slate-300 overflow-hidden z-0"
      />

      {/* Base Layer Switcher */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg bg-white/95 p-1 shadow-md border border-slate-200 backdrop-blur-sm">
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
              onClick={() => setBaseLayer('google_streets')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${baseLayer === 'google_streets'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
                }`}
            >
              Google Map
            </button>
            <button
              type="button"
              onClick={() => setBaseLayer('google_hybrid')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${baseLayer === 'google_hybrid'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
                }`}
            >
              Satelit
            </button>
          </>
        )}
      </div>
    </div>
  );
}
