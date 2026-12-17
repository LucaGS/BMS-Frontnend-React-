import React, { useEffect, useRef, useState } from 'react';
import { ensureLeafletAssets, hasValidCoordinates, MAX_MAP_ZOOM, type LeafletWindow } from '@/shared/maps/leafletUtils';
import { useT } from '@/shared/i18n';
import type { PublicTree } from '../api';
import type { CustomerStatus } from '../customerStatus';

type PublicTreeMapProps = {
  trees: PublicTree[];
  statusOf: (tree: PublicTree) => CustomerStatus;
  center: [number, number] | null;
  focusTreeId: number | null;
  onSelectTree: (treeId: number) => void;
};

// Gleiche Bedeutung wie die Farbpunkte in der Liste; Werte aus den App-Tokens (hell).
// Nur die Teile von Leaflet, die hier gebraucht werden (Leaflet wird zur Laufzeit vom CDN geladen).
type LeafletMarker = { getLatLng: () => unknown; openTooltip?: () => void };
type LeafletMap = {
  remove?: () => void;
  getZoom: () => number;
  setView: (center: unknown, zoom: number) => void;
};

const STATUS_COLORS: Record<CustomerStatus, string> = {
  action: '#c4291c',
  attention: '#b25000',
  pending: '#8e8e93',
  ok: '#1e7b4f',
};

/** Lageplan mit allen Bäumen der Fläche, eingefärbt nach Zustand. Antippen öffnet den Baum in der Liste. */
const PublicTreeMap: React.FC<PublicTreeMapProps> = ({ trees, statusOf, center, focusTreeId, onSelectTree }) => {
  const t = useT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef<Map<number, LeafletMarker>>(new Map());
  const [failed, setFailed] = useState(false);
  const selectRef = useRef(onSelectTree);
  selectRef.current = onSelectTree;

  useEffect(() => {
    let cancelled = false;
    const markers = markersRef.current;
    ensureLeafletAssets()
      .then(() => {
        const L = (window as LeafletWindow).L;
        if (cancelled || !L || !containerRef.current || mapRef.current) {
          return;
        }
        const map = L.map(containerRef.current, { maxZoom: MAX_MAP_ZOOM, scrollWheelZoom: false, tap: true });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: MAX_MAP_ZOOM,
          maxNativeZoom: 19,
          attribution: '&copy; OpenStreetMap',
        }).addTo(map);
        mapRef.current = map;

        const points: Array<[number, number]> = [];
        trees.forEach((tree) => {
          if (!hasValidCoordinates(tree.latitude, tree.longitude, { allowZero: false })) {
            return;
          }
          const color = STATUS_COLORS[statusOf(tree)];
          const marker = L.circleMarker([tree.latitude, tree.longitude], {
            radius: 9,
            color: '#ffffff',
            weight: 2,
            fillColor: color,
            fillOpacity: 1,
          }).addTo(map);
          marker.bindTooltip(String(tree.number), { direction: 'top', offset: [0, -8] });
          marker.on('click', () => selectRef.current(tree.id));
          markersRef.current.set(tree.id, marker);
          points.push([tree.latitude, tree.longitude]);
        });

        if (points.length > 1) {
          map.fitBounds(points, { padding: [24, 24], maxZoom: 19 });
        } else if (points.length === 1) {
          map.setView(points[0], 18);
        } else if (center) {
          map.setView(center, 17);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });

    return () => {
      cancelled = true;
      mapRef.current?.remove?.();
      mapRef.current = null;
      markers.clear();
    };
    // Karte nur einmal pro Datensatz aufbauen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trees]);

  useEffect(() => {
    if (focusTreeId == null || !mapRef.current) {
      return;
    }
    const marker = markersRef.current.get(focusTreeId);
    if (marker) {
      mapRef.current.setView(marker.getLatLng(), Math.max(mapRef.current.getZoom(), 18));
      marker.openTooltip?.();
    }
  }, [focusTreeId]);

  if (failed) {
    return <p className="share-map__fallback">{t('Die Karte konnte nicht geladen werden.')}</p>;
  }

  return <div ref={containerRef} className="share-map__canvas" role="region" aria-label={t('Lageplan der Bäume')} />;
};

export default PublicTreeMap;
