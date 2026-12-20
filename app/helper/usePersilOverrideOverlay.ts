import { useEffect } from 'react';
import * as maplibregl from 'maplibre-gl';

export const STATUS_COLOR_MATCH: maplibregl.ExpressionSpecification = [
  'match',
  ['get', 'status_pendataan'],
  'terverifikasi', '#16a34a',
  'menunggu_verifikasi_kelurahan', '#2563eb',
  'menunggu_verifikasi_rw', '#0ea5e9',
  'menunggu_verifikasi_rt', '#10b981', // hijau sesuai temuan zoom tinggi Anda
  'revisi', '#f59e0b',
  'belum_terdata', '#ef4444',
  '#94a3b8',
];

interface Options {
  map: maplibregl.Map | null;
  mapReady: boolean;
  overrideIds: number[];
  refreshKey: number;
  beforeId?: string; // mis. layer label/popup agar tetap di atas
}

export function usePersilOverrideOverlay({
  map,
  mapReady,
  overrideIds,
  refreshKey,
  beforeId,
}: Options) {
  useEffect(() => {
    if (!map || !mapReady) return;

    const sourceId = 'persil_override_source';
    const fillId = 'persil-override-fill';
    const lineId = 'persil-override-line';

    if (!map.getSource(sourceId)) {
      map.addSource(sourceId, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'persil_id',
      });
    }

    if (!map.getLayer(fillId)) {
      map.addLayer(
        {
          id: fillId,
          type: 'fill',
          source: sourceId,
          paint: {
            'fill-color': STATUS_COLOR_MATCH,
            'fill-opacity': 0.72,
          },
        },
        beforeId
      );
    }

    if (!map.getLayer(lineId)) {
      map.addLayer(
        {
          id: lineId,
          type: 'line',
          source: sourceId,
          paint: {
            'line-color': '#111827',
            'line-width': 2,
          },
        },
        beforeId
      );
    }
  }, [map, mapReady, beforeId]);

  useEffect(() => {
    if (!map || !mapReady) return;
    const source = map.getSource('persil_override_source') as maplibregl.GeoJSONSource | undefined;
    if (!source) return;

    if (overrideIds.length === 0) {
      source.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    const controller = new AbortController();
    const qs = encodeURIComponent(overrideIds.join(','));

    fetch(`/api/persil/overlay?ids=${qs}&_t=${refreshKey}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((geojson) => {
        if (!map.getSource('persil_override_source')) return;
        source.setData(geojson);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error('Gagal sync overlay persil:', err);
        }
      });

    return () => controller.abort();
  }, [map, mapReady, overrideIds, refreshKey]);
}