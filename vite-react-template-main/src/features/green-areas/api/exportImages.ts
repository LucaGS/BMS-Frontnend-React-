import { API_BASE_URL } from '@/shared/config/appConfig';
import { authFetch } from '@/shared/lib/auth';
import { hasValidCoordinates } from '@/shared/maps/leafletUtils';
import { getCachedTreeImageUrl } from '@/features/trees/utils/treeImageCache';
import type { Tree } from '@/features/trees/types';

/**
 * Bilder für den PDF-Export: Lagekarte der Grünfläche und ein Foto pro Baum.
 * Beides ist optional; schlägt etwas fehl, wird das PDF einfach ohne dieses Bild erzeugt.
 */

const TILE_SIZE = 256;
const MAX_ZOOM = 19;
const MIN_ZOOM = 3;
const MAP_PADDING = 60;
export const AREA_MAP_WIDTH = 1200;
export const AREA_MAP_HEIGHT = 640;
const PHOTO_MAX_DIMENSION = 720;
const PHOTO_CONCURRENCY = 4;
const TILE_URL = 'https://tile.openstreetmap.org';

export type MapMarker = {
  latitude: number;
  longitude: number;
  label: string;
  highlight?: boolean;
};

const lonToWorldX = (longitude: number, zoom: number) => ((longitude + 180) / 360) * TILE_SIZE * 2 ** zoom;

const latToWorldY = (latitude: number, zoom: number) => {
  const clamped = Math.max(Math.min(latitude, 85.05112878), -85.05112878);
  const rad = (clamped * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * TILE_SIZE * 2 ** zoom;
};

export type MapViewport = { zoom: number; centerX: number; centerY: number };

/** Höchste Zoomstufe, bei der alle Marker (mit Rand) ins Bild passen. */
export const computeMapViewport = (
  markers: Array<Pick<MapMarker, 'latitude' | 'longitude'>>,
  width = AREA_MAP_WIDTH,
  height = AREA_MAP_HEIGHT,
): MapViewport | null => {
  if (markers.length === 0) {
    return null;
  }
  for (let zoom = MAX_ZOOM; zoom >= MIN_ZOOM; zoom -= 1) {
    const xs = markers.map((marker) => lonToWorldX(marker.longitude, zoom));
    const ys = markers.map((marker) => latToWorldY(marker.latitude, zoom));
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanY = Math.max(...ys) - Math.min(...ys);
    // Einzelner Baum: nicht maximal hineinzoomen.
    const fits = spanX <= width - 2 * MAP_PADDING && spanY <= height - 2 * MAP_PADDING;
    if (fits && (markers.length > 1 || zoom <= 18)) {
      return {
        zoom,
        centerX: (Math.max(...xs) + Math.min(...xs)) / 2,
        centerY: (Math.max(...ys) + Math.min(...ys)) / 2,
      };
    }
  }
  return null;
};

const loadBitmap = async (url: string, init?: RequestInit) => {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return createImageBitmap(await response.blob());
};

const drawMarker = (ctx: CanvasRenderingContext2D, x: number, y: number, marker: MapMarker) => {
  const radius = marker.label.length > 2 ? 22 : 18;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = marker.highlight ? '#b42318' : '#2f6f3e';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(marker.label, x, y + 0.5);
};

/** Zeichnet eine OpenStreetMap-Karte mit nummerierten Baum-Markern als PNG-Data-URL. */
export const renderAreaMapImage = async (markers: MapMarker[]): Promise<string | null> => {
  const viewport = computeMapViewport(markers);
  if (!viewport || typeof document === 'undefined') {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = AREA_MAP_WIDTH;
  canvas.height = AREA_MAP_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  const left = viewport.centerX - AREA_MAP_WIDTH / 2;
  const top = viewport.centerY - AREA_MAP_HEIGHT / 2;
  const tileCount = 2 ** viewport.zoom;
  const tiles: Array<{ x: number; y: number }> = [];
  for (let ty = Math.floor(top / TILE_SIZE); ty <= Math.floor((top + AREA_MAP_HEIGHT) / TILE_SIZE); ty += 1) {
    for (let tx = Math.floor(left / TILE_SIZE); tx <= Math.floor((left + AREA_MAP_WIDTH) / TILE_SIZE); tx += 1) {
      if (ty >= 0 && ty < tileCount) {
        tiles.push({ x: tx, y: ty });
      }
    }
  }

  ctx.fillStyle = '#e8ecef';
  ctx.fillRect(0, 0, AREA_MAP_WIDTH, AREA_MAP_HEIGHT);

  const results = await Promise.allSettled(
    tiles.map(async (tile) => {
      const wrappedX = ((tile.x % tileCount) + tileCount) % tileCount;
      const bitmap = await loadBitmap(`${TILE_URL}/${viewport.zoom}/${wrappedX}/${tile.y}.png`);
      ctx.drawImage(bitmap, tile.x * TILE_SIZE - left, tile.y * TILE_SIZE - top);
    }),
  );
  if (results.every((result) => result.status === 'rejected')) {
    // Ohne Kartenkacheln ist die Karte wertlos.
    return null;
  }

  markers
    .slice()
    .sort((a, b) => Number(Boolean(a.highlight)) - Number(Boolean(b.highlight)))
    .forEach((marker) => {
      drawMarker(
        ctx,
        lonToWorldX(marker.longitude, viewport.zoom) - left,
        latToWorldY(marker.latitude, viewport.zoom) - top,
        marker,
      );
    });

  const attribution = '© OpenStreetMap-Mitwirkende';
  ctx.font = '16px Helvetica, Arial, sans-serif';
  const textWidth = ctx.measureText(attribution).width;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(AREA_MAP_WIDTH - textWidth - 12, AREA_MAP_HEIGHT - 24, textWidth + 12, 24);
  ctx.fillStyle = '#333333';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(attribution, AREA_MAP_WIDTH - 6, AREA_MAP_HEIGHT - 12);

  return canvas.toDataURL('image/png');
};

export const buildTreeMarkers = (trees: Array<{ tree: Tree; highlight?: boolean }>): MapMarker[] =>
  trees
    .filter(({ tree }) => hasValidCoordinates(tree.latitude, tree.longitude, { allowZero: false }))
    .map(({ tree, highlight }) => ({
      latitude: tree.latitude as number,
      longitude: tree.longitude as number,
      label: String(tree.number),
      highlight,
    }));

const toJpegDataUrl = async (source: Blob) => {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, PHOTO_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas not available');
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.78);
};

const firstImageSource = (payload: unknown): string | null => {
  if (!Array.isArray(payload)) {
    return null;
  }
  for (const item of payload) {
    if (typeof item === 'string' && item) {
      return item;
    }
    if (item && typeof item === 'object') {
      const { contentUrl, url, imageUrl, data, contentType } = item as Record<string, unknown>;
      if (typeof url === 'string' && url) return url;
      if (typeof imageUrl === 'string' && imageUrl) return imageUrl;
      if (typeof data === 'string' && data) {
        return `data:${typeof contentType === 'string' && contentType ? contentType : 'image/jpeg'};base64,${data}`;
      }
      if (typeof contentUrl === 'string' && contentUrl) return `content:${contentUrl}`;
    }
  }
  return null;
};

const loadTreePhoto = async (treeId: number): Promise<string | null> => {
  const response = await authFetch(`${API_BASE_URL}/api/Images/GetImages/${treeId}`);
  if (!response.ok) {
    return null;
  }
  const source = firstImageSource(await response.json());
  if (!source) {
    return null;
  }
  const objectUrl = source.startsWith('content:') ? await getCachedTreeImageUrl(source.slice(8)) : source;
  const blob = await (await fetch(objectUrl)).blob();
  return toJpegDataUrl(blob);
};

/** Lädt je Baum das erste Foto, verkleinert auf PDF-Größe. Fehlende Fotos ergeben `null`. */
export const loadTreePhotos = async (treeIds: number[]): Promise<Record<number, string | null>> => {
  const photos: Record<number, string | null> = {};
  let nextIndex = 0;
  const runners = Array.from({ length: Math.min(PHOTO_CONCURRENCY, treeIds.length) }, async () => {
    while (nextIndex < treeIds.length) {
      const treeId = treeIds[nextIndex++];
      try {
        photos[treeId] = await loadTreePhoto(treeId);
      } catch (error) {
        console.warn(`Photo for tree ${treeId} could not be added to the PDF.`, error);
        photos[treeId] = null;
      }
    }
  });
  await Promise.all(runners);
  return photos;
};
