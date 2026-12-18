/** Hilfsfunktionen für Standorte (GPS, Entfernungen). */

/** 0/0 ist kein echter Standort, sondern ein leer gelassenes Koordinatenfeld. */
export const hasLocation = (latitude?: number | null, longitude?: number | null): boolean =>
  typeof latitude === 'number' &&
  typeof longitude === 'number' &&
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  !(latitude === 0 && longitude === 0);

/** Entfernung zweier Punkte in Metern (Haversine). */
export const distanceMeters = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earthRadius = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(a));
};

export const formatDistance = (meters: number): string =>
  meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} km`;

export type CurrentPosition = { latitude: number; longitude: number; accuracy: number };

export const getCurrentPosition = (): Promise<CurrentPosition> =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation not available'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        }),
      (geoError) => reject(geoError),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  });
