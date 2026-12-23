import data from './boundaries.json' with { type: 'json' };
import { deepFreeze } from './freeze';
import { getProvinceById } from './index';
import type { LatLng, Province, ProvinceId } from './types';

export type Position = readonly [number, number];

export interface PolygonGeometry {
  readonly type: 'Polygon';
  readonly coordinates: readonly (readonly Position[])[];
}

export interface MultiPolygonGeometry {
  readonly type: 'MultiPolygon';
  readonly coordinates: readonly (readonly (readonly Position[])[])[];
}

export interface ProvinceFeature {
  readonly type: 'Feature';
  readonly id: ProvinceId;
  readonly properties: { readonly id: ProvinceId; readonly en: string; readonly fa: string };
  readonly geometry: PolygonGeometry | MultiPolygonGeometry;
}

export interface ProvinceBoundaries {
  readonly type: 'FeatureCollection';
  readonly features: readonly ProvinceFeature[];
}

export interface ProvinceAtOptions {
  maxDistanceKm?: number;
}

type Ring = Float64Array;

interface IndexedFeature {
  id: ProvinceId;
  polygons: (readonly Ring[])[];
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export const provinceBoundaries: ProvinceBoundaries = deepFreeze(data as unknown as ProvinceBoundaries);

const featureById = new Map<ProvinceId, ProvinceFeature>(
  provinceBoundaries.features.map((feature) => [feature.id, feature]),
);

const KM_PER_DEGREE = 111.195;

function toRing(positions: readonly Position[]): Ring {
  const ring = new Float64Array(positions.length * 2);
  positions.forEach(([lng, lat], i) => {
    ring[i * 2] = lng;
    ring[i * 2 + 1] = lat;
  });
  return ring;
}

const indexed: IndexedFeature[] = provinceBoundaries.features.map((feature) => {
  const { geometry } = feature;
  const shapes = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const polygons = shapes.map((rings) => rings.map(toRing));
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const polygon of polygons) {
    const outer = polygon[0] ?? [];
    for (let i = 0; i < outer.length; i += 2) {
      const lng = outer[i] as number;
      const lat = outer[i + 1] as number;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return { id: feature.id, polygons, minLng, minLat, maxLng, maxLat };
});

function insideRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  let xj = ring[ring.length - 2] as number;
  let yj = ring[ring.length - 1] as number;
  for (let i = 0; i < ring.length; i += 2) {
    const xi = ring[i] as number;
    const yi = ring[i + 1] as number;
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    xj = xi;
    yj = yi;
  }
  return inside;
}

function insidePolygon(lng: number, lat: number, polygon: readonly Ring[]): boolean {
  const outer = polygon[0];
  if (!outer || !insideRing(lng, lat, outer)) return false;
  for (let h = 1; h < polygon.length; h++) {
    if (insideRing(lng, lat, polygon[h] as Ring)) return false;
  }
  return true;
}

function distanceToSegmentKm(lng: number, lat: number, ring: Ring, end: number): number {
  const kx = KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const ky = KM_PER_DEGREE;
  const ax = ((ring[end - 2] as number) - lng) * kx;
  const ay = ((ring[end - 1] as number) - lat) * ky;
  const bx = ((ring[end] as number) - lng) * kx;
  const by = ((ring[end + 1] as number) - lat) * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
  const px = ax + t * dx;
  const py = ay + t * dy;
  return Math.sqrt(px * px + py * py);
}

function distanceToFeatureKm(lng: number, lat: number, feature: IndexedFeature, limitKm: number): number {
  const marginLng = limitKm / (KM_PER_DEGREE * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  const marginLat = limitKm / KM_PER_DEGREE;
  if (
    lng < feature.minLng - marginLng ||
    lng > feature.maxLng + marginLng ||
    lat < feature.minLat - marginLat ||
    lat > feature.maxLat + marginLat
  ) {
    return Infinity;
  }
  let best = Infinity;
  for (const polygon of feature.polygons) {
    for (const ring of polygon) {
      for (let i = 2; i < ring.length; i += 2) {
        const d = distanceToSegmentKm(lng, lat, ring, i);
        if (d < best) best = d;
      }
    }
  }
  return best;
}

function isLatLng(value: unknown): value is LatLng {
  return (
    typeof value === 'object' &&
    value !== null &&
    Number.isFinite((value as LatLng).lat) &&
    Number.isFinite((value as LatLng).lng)
  );
}

export function getProvinceAt(point: LatLng, options: ProvinceAtOptions = {}): Province | undefined {
  if (!isLatLng(point)) return undefined;
  const { lat, lng } = point;
  for (const feature of indexed) {
    if (lng < feature.minLng || lng > feature.maxLng || lat < feature.minLat || lat > feature.maxLat) continue;
    if (feature.polygons.some((polygon) => insidePolygon(lng, lat, polygon))) return getProvinceById(feature.id);
  }
  const limitKm = typeof options.maxDistanceKm === 'number' && options.maxDistanceKm >= 0 ? options.maxDistanceKm : 5;
  if (limitKm === 0) return undefined;
  let bestId: ProvinceId | undefined;
  let bestDistance = limitKm;
  for (const feature of indexed) {
    const d = distanceToFeatureKm(lng, lat, feature, limitKm);
    if (d <= bestDistance) {
      bestDistance = d;
      bestId = feature.id;
    }
  }
  return bestId === undefined ? undefined : getProvinceById(bestId);
}

export function getProvinceBoundary(provinceId: ProvinceId): ProvinceFeature | undefined {
  return featureById.get(provinceId);
}
