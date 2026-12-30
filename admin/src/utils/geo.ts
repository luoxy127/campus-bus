import type { LngLat } from '@/api/types';

const EARTH_RADIUS = 6371008.8;
const toRad = (deg: number): number => (deg * Math.PI) / 180;

export function haversine(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 折线总长度（米），用于路线编辑时实时估算里程 */
export function polylineLength(points: LngLat[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    total += haversine(points[i], points[i + 1]);
  }
  return Math.round(total);
}
