export interface LatLng {
  lat: number;
  lng: number;
}

/** Block 13-D, Gulshan-e-Iqbal: used when the device will not share its location. */
export const FALLBACK_POS: LatLng = { lat: 24.9215, lng: 67.0922 };

export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Fuzz coordinates within ~100m radius for citizen privacy on public feeds. */
export function fuzzGpsLocation(pos: LatLng, radiusM = 100): LatLng {
  const angle = Math.random() * 2 * Math.PI;
  const distance = Math.sqrt(Math.random()) * radiusM;
  const dLat = (distance * Math.cos(angle)) / 111320;
  const dLng = (distance * Math.sin(angle)) / (111320 * Math.cos((pos.lat * Math.PI) / 180));
  return {
    lat: Number((pos.lat + dLat).toFixed(5)),
    lng: Number((pos.lng + dLng).toFixed(5)),
  };
}

/** 50m radius geofencing check for field officers arriving on-site. */
export function isWithinGeofence(officerPos: LatLng, issuePos: LatLng, radiusM = 50): boolean {
  return distanceM(officerPos, issuePos) <= radiusM;
}

/** Half-height of the map window in degrees latitude (about 15 km), wide enough for most of Karachi. */
const SPAN_LAT = 0.14;

/** Position of a point inside a map window centred on `center`, in percent. Null when off the map. */
export function project(p: LatLng, center: LatLng): { x: number; y: number } | null {
  const spanLng = SPAN_LAT / Math.cos((center.lat * Math.PI) / 180);
  const x = 44 + ((p.lng - center.lng) / spanLng) * 50;
  const y = 46 - ((p.lat - center.lat) / SPAN_LAT) * 50;
  if (x < 3 || x > 97 || y < 3 || y > 97) return null;
  return { x, y };
}

export function getPosition(timeoutMs = 8000): Promise<{ pos: LatLng; accuracy: number | null }> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ pos: FALLBACK_POS, accuracy: null });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ pos: { lat: p.coords.latitude, lng: p.coords.longitude }, accuracy: p.coords.accuracy }),
      () => resolve({ pos: FALLBACK_POS, accuracy: null }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

export function fmtCoords(p: LatLng): string {
  return `${p.lat.toFixed(4)}° ${p.lat >= 0 ? 'N' : 'S'}, ${p.lng.toFixed(4)}° ${p.lng >= 0 ? 'E' : 'W'}`;
}

const MAP_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><rect width='100' height='100' fill='#e9efec'/><path d='M0 88 Q20 80 40 90 T100 82 V100 H0Z' fill='#c6dde3'/><rect x='54' y='8' width='14' height='10' fill='#d5e4cc'/><g stroke='#fff' stroke-width='2.2' fill='none'><path d='M0 30 L100 22'/><path d='M20 0 L34 86'/><path d='M0 56 L100 48'/><path d='M72 0 L62 84'/><path d='M0 74 L90 66'/></g><g stroke='#fff' stroke-width='.9' fill='none'><path d='M0 12 L100 8'/><path d='M48 0 L52 86'/><path d='M0 42 L100 38'/><path d='M86 0 L90 70'/></g></svg>";
export const MAP_BG = `url("data:image/svg+xml,${encodeURIComponent(MAP_SVG)}") center/100% 100% no-repeat`;
