import { getAllCities } from '@code-plate/iran-cities';
import type { CoordinateConfidence, LatLng } from '@code-plate/iran-cities';
import { provinceBoundaries } from '@code-plate/iran-cities/boundaries';
import type { Position } from '@code-plate/iran-cities/boundaries';

const BOUNDS = { west: 43.7, east: 63.6, south: 24.3, north: 40 };
const RADIANS = Math.PI / 180;

export const MAP_WIDTH = 1000;

const scale = MAP_WIDTH / ((BOUNDS.east - BOUNDS.west) * RADIANS);

function mercator(lat: number): number {
  return Math.log(Math.tan(Math.PI / 4 + (lat * RADIANS) / 2));
}

const top = mercator(BOUNDS.north);

export const MAP_HEIGHT = Math.round((top - mercator(BOUNDS.south)) * scale);

export function project({ lat, lng }: LatLng): [number, number] {
  return [(lng - BOUNDS.west) * RADIANS * scale, (top - mercator(lat)) * scale];
}

export function unproject(x: number, y: number): LatLng {
  return {
    lat: (2 * Math.atan(Math.exp(top - y / scale)) - Math.PI / 2) / RADIANS,
    lng: x / scale / RADIANS + BOUNDS.west,
  };
}

function ringPath(ring: readonly Position[]): string {
  const points = ring.map(([lng, lat]) => project({ lat, lng }).map((n) => n.toFixed(1)).join(' '));
  return `M${points.join('L')}Z`;
}

export const provincePaths = provinceBoundaries.features.map(({ id, geometry }) => {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return { id, d: polygons.map((rings) => rings.map(ringPath).join('')).join('') };
});

function dotsPath(confidence: CoordinateConfidence): string {
  return getAllCities()
    .filter((city) => city.coordinates?.confidence === confidence)
    .map((city) => `M${project(city.coordinates as LatLng).map((n) => n.toFixed(1)).join(' ')}h0`)
    .join('');
}

export const cityDots: Record<CoordinateConfidence, string> = {
  high: dotsPath('high'),
  medium: dotsPath('medium'),
  low: dotsPath('low'),
};
