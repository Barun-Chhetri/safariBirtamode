import type { LatLon, Point2D } from '../types';

/** Mukti Chowk, Birtamode, Jhapa, Nepal */
export const CENTER_LAT = 26.6430;
export const CENTER_LON = 87.9910;

const METERS_PER_DEG_LAT = 110540;
const METERS_PER_DEG_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);

/** Maximum playable radius in meters from Mukti Chowk (covers all outer school wards) */
export const WORLD_RADIUS = 1680;

export function latLonToWorld(lat: number, lon: number): Point2D {
  return {
    x: (lon - CENTER_LON) * METERS_PER_DEG_LON,
    z: -(lat - CENTER_LAT) * METERS_PER_DEG_LAT,
  };
}

export function pointLatLonToWorld(ll: LatLon): Point2D {
  return latLonToWorld(ll.lat, ll.lon);
}

export function worldToLatLon(x: number, z: number): LatLon {
  return {
    lat: CENTER_LAT - z / METERS_PER_DEG_LAT,
    lon: CENTER_LON + x / METERS_PER_DEG_LON,
  };
}

export function dist2D(a: Point2D, b: Point2D): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return a + diff * t;
}
