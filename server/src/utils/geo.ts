import type { LngLat } from '../types';

const EARTH_RADIUS = 6371008.8;
const toRad = (deg: number): number => (deg * Math.PI) / 180;

/** 两点球面距离（米） */
export function haversine(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * 点到线段的最短距离（米）。
 * 在点附近做等距圆柱投影，把经纬度换算成米制平面坐标后求垂足，误差在百米级范围内可忽略。
 */
function pointToSegment(p: LngLat, a: LngLat, b: LngLat): number {
  const latRef = toRad((a[1] + b[1] + p[1]) / 3);
  const mx = EARTH_RADIUS * Math.PI / 180;
  const toXY = (q: LngLat): [number, number] => [q[0] * mx * Math.cos(latRef), q[1] * mx];

  const [px, py] = toXY(p);
  const [ax, ay] = toXY(a);
  const [bx, by] = toXY(b);

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);

  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/** 点到整条折线（路线）的最短距离（米） */
export function distanceToPolyline(p: LngLat, line: LngLat[]): number {
  if (line.length === 0) return Number.POSITIVE_INFINITY;
  if (line.length === 1) return haversine(p, line[0]);

  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < line.length - 1; i += 1) {
    min = Math.min(min, pointToSegment(p, line[i], line[i + 1]));
  }
  return min;
}

/** 折线总长度（米） */
export function polylineLength(line: LngLat[]): number {
  let total = 0;
  for (let i = 0; i < line.length - 1; i += 1) {
    total += haversine(line[i], line[i + 1]);
  }
  return Math.round(total);
}

/** 安全解析路线坐标 JSON */
export function parsePoints(raw: string): LngLat[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is number[] =>
          Array.isArray(item) &&
          item.length >= 2 &&
          Number.isFinite(Number(item[0])) &&
          Number.isFinite(Number(item[1])),
      )
      .map((item) => [Number(item[0]), Number(item[1])] as LngLat);
  } catch {
    return [];
  }
}

/**
 * 在线性插值基础上生成一条演示用的平滑折线。
 * 仅用于种子数据与「无高德 Key 时的本地预览」，真实路线应由管理端在地图上点选。
 */
export function interpolateLine(waypoints: LngLat[], segmentsPerLeg = 6): LngLat[] {
  const result: LngLat[] = [];
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const [x1, y1] = waypoints[i];
    const [x2, y2] = waypoints[i + 1];
    for (let s = 0; s < segmentsPerLeg; s += 1) {
      const t = s / segmentsPerLeg;
      result.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
  }
  result.push(waypoints[waypoints.length - 1]);
  return result;
}
