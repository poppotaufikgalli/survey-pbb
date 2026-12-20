'use client';

import React, { useEffect, useRef, useState } from 'react';
import type LType from 'leaflet';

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

interface AdminMapPersilProps {
  persil_id: number;
  nib_bpn: string | null;
  nop_utama: string | null;
  kode_rw: string | null;
  kode_rt: string | null;
  luas_bpn_m2: number | null;
  status_pendataan: string;
  jumlah_pengajuan: number;
  sudah_diisi: boolean;
}

type BaseLayerType = 'osm' | 'google_streets' | 'google_hybrid';

interface AdminMapViewProps {
  geojson: GeoJSON.FeatureCollection | null;
  points: AdminMapPoint[];
  tileVersion?: number;
  onSelectPoint?: (id: number) => void;
}

export default function AdminMapView({
  geojson,
  points,
  onSelectPoint,
}: AdminMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const LRef = useRef<typeof LType | null>(null);
  const baseLayerRef = useRef<LType.TileLayer | null>(null);
  const geoLayerRef = useRef<LType.GeoJSON | null>(null);
  const pointsLayerRef = useRef<LType.LayerGroup | null>(null);
  const onSelectPointRef = useRef(onSelectPoint);
  onSelectPointRef.current = onSelectPoint;

  const googleMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  const hasGoogleKey = googleMapsKey.trim().length > 0;

  const [mapReady, setMapReady] = useState(false);
  const [baseLayer, setBaseLayer] = useState<BaseLayerType>(
    hasGoogleKey ? 'google_streets' : 'osm'
  );

  // Inisialisasi Leaflet Map hanya di browser
  useEffect(() => {
    let active = true;
    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import('leaflet')).default;
      if (!active || !containerRef.current) return;
      LRef.current = L;

      const map = L.map(containerRef.current, {
        center: [0.9188, 104.455],
        zoom: 16,
        zoomControl: true,
      });

      mapRef.current = map;
      setMapReady(true);
      setTimeout(() => map.invalidateSize(), 150);
    }

    initMap();
    return () => {
      active = false;
      setMapReady(false);
      baseLayerRef.current = null;
      geoLayerRef.current = null;
      pointsLayerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Base layer switcher (OSM / Google Map / Google Satelit)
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

  // Render poligon bidang berwarna (Hijau = Sudah Diisi, Merah = Belum Diisi)
  useEffect(() => {
    const map = mapRef.current;
    const L = LRef.current;
    if (!mapReady || !map || !L) return;

    if (geoLayerRef.current) {
      geoLayerRef.current.remove();
      geoLayerRef.current = null;
    }

    if (geojson && geojson.features && geojson.features.length > 0) {
      const layer = L.geoJSON(geojson, {
        style: (feature) => {
          const props = feature?.properties as AdminMapPersilProps | undefined;
          const filled = Boolean(props?.sudah_diisi);
          return {
            color: filled ? '#15803d' : '#dc2626',
            weight: filled ? 2 : 1.2,
            fillColor: filled ? '#22c55e' : '#f87171',
            fillOpacity: filled ? 0.5 : 0.25,
          };
        },
        onEachFeature: (feature, featureLayer) => {
          const p = feature.properties as AdminMapPersilProps;
          const statusLabel = p.sudah_diisi ? 'Sudah Diisi' : 'Belum Diisi';
          featureLayer.bindPopup(
            `<div style="font-size:12px;line-height:1.5">
              <div><strong>Persil #${p.persil_id}</strong> (${statusLabel})</div>
              <div>RW ${p.kode_rw || '-'} / RT ${p.kode_rt || '-'}</div>
              <div>NIB: <strong>${p.nib_bpn || '-'}</strong></div>
              <div>Luas: ${p.luas_bpn_m2 ? `${p.luas_bpn_m2} m²` : '-'}</div>
              <div>Status: ${p.status_pendataan}</div>
            </div>`
          );
          featureLayer.bindTooltip(
            `RW ${p.kode_rw || '-'} / RT ${p.kode_rt || '-'} · ${statusLabel}`,
            { sticky: true }
          );
        },
      }).addTo(map);

      geoLayerRef.current = layer;
      const bounds = layer.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [24, 24], maxZoom: 18 });
      }
    }
  }, [geojson, mapReady]);

  // Render titik lokasi pengajuan yang masuk
  useEffect(() => {
    const map = mapRef.current;
    const L = LRef.current;
    if (!mapReady || !map || !L) return;

    if (pointsLayerRef.current) {
      pointsLayerRef.current.remove();
      pointsLayerRef.current = null;
    }

    const group = L.layerGroup();
    for (const pt of points) {
      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: 6,
        color: '#064e3b',
        fillColor: '#10b981',
        fillOpacity: 1,
        weight: 2,
      });

      marker.bindTooltip(
        `${pt.nama_pemilik} (NOP: ${pt.nop_input})`,
        { direction: 'top' }
      );
      marker.on('click', () => {
        if (onSelectPointRef.current) {
          onSelectPointRef.current(pt.id);
        }
      });
      marker.addTo(group);
    }

    group.addTo(map);
    pointsLayerRef.current = group;
  }, [points, mapReady]);

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        className="w-full h-[65vh] min-h-[420px] rounded-2xl border border-slate-300 overflow-hidden z-0"
      />

      {/* Base Layer Switcher */}
      <div className="absolute top-3 right-3 z-[400] flex items-center gap-1 rounded-lg bg-white/95 p-1 shadow-md border border-slate-200 backdrop-blur-sm">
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
              onClick={() => setBaseLayer('google_streets')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                baseLayer === 'google_streets'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              Google Map
            </button>
            <button
              type="button"
              onClick={() => setBaseLayer('google_hybrid')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                baseLayer === 'google_hybrid'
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
