import type {
  CoordinateConfidence,
  Coordinates,
  FlatCity,
  IranCities,
  IranCitiesGeo,
  LatLng,
  NearestCitiesOptions,
  NearestCity,
  Query,
} from './types';

const EARTH_RADIUS_KM = 6371.0088;
const DEFAULT_NEAREST_LIMIT = 5;

const CONFIDENCE_LEVEL: Readonly<Record<CoordinateConfidence, number>> = { low: 0, medium: 1, high: 2 };

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversine(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function isLatLng(value: unknown): value is LatLng {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as LatLng).lat === 'number' &&
    typeof (value as LatLng).lng === 'number' &&
    Number.isFinite((value as LatLng).lat) &&
    Number.isFinite((value as LatLng).lng)
  );
}

interface UnitVector {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

interface CityPosition extends UnitVector {
  readonly city: FlatCity;
  readonly coordinates: Coordinates;
  readonly level: number;
}

interface Candidate {
  readonly position: CityPosition;
  readonly chord: number;
}

function toUnitVector({ lat, lng }: LatLng): UnitVector {
  const phi = toRadians(lat);
  const lambda = toRadians(lng);
  return { x: Math.cos(phi) * Math.cos(lambda), y: Math.cos(phi) * Math.sin(lambda), z: Math.sin(phi) };
}

function isCloser(a: Candidate | undefined, b: Candidate | undefined): boolean {
  return !!a && !!b && a.chord < b.chord;
}

export function createGeo(api: IranCities): IranCitiesGeo {
  function resolve(point: LatLng | Query): { coords?: LatLng; city?: FlatCity } {
    if (isLatLng(point)) return { coords: { lat: point.lat, lng: point.lng } };
    if (typeof point !== 'string' && typeof point !== 'number') return {};
    const city = api.getCity(point);
    return { coords: city?.coordinates, city };
  }

  function getDistance(from: LatLng | Query, to: LatLng | Query): number | undefined {
    const a = resolve(from).coords;
    const b = resolve(to).coords;
    return a && b ? haversine(a, b) : undefined;
  }

  let positions: CityPosition[] | undefined;

  function getPositions(): CityPosition[] {
    positions ??= api
      .getAllCities()
      .filter((city) => city.coordinates)
      .map((city) => {
        const coordinates = city.coordinates as Coordinates;
        return { city, coordinates, level: CONFIDENCE_LEVEL[coordinates.confidence], ...toUnitVector(coordinates) };
      });
    return positions;
  }

  function getNearestCities(point: LatLng | Query, options: NearestCitiesOptions = {}): NearestCity[] {
    const { coords, city: origin } = resolve(point);
    if (!coords) return [];
    const { limit, minConfidence, maxDistanceKm } = options;
    const size = typeof limit === 'number' && limit >= 0 ? Math.floor(limit) || Infinity : DEFAULT_NEAREST_LIMIT;
    const minLevel = CONFIDENCE_LEVEL[minConfidence ?? 'low'] ?? 0;
    const maxKm = typeof maxDistanceKm === 'number' && maxDistanceKm >= 0 ? maxDistanceKm : Infinity;

    const { x, y, z } = toUnitVector(coords);
    const candidates: Candidate[] = [];
    for (const position of getPositions()) {
      if (position.city === origin || position.level < minLevel) continue;
      const chord = (position.x - x) ** 2 + (position.y - y) ** 2 + (position.z - z) ** 2;
      if (candidates.length >= size && chord >= (candidates[size - 1] as Candidate).chord) continue;
      candidates.push({ position, chord });
      if (size === Infinity) continue;
      for (let i = candidates.length - 1; i > 0 && isCloser(candidates[i], candidates[i - 1]); i--) {
        [candidates[i - 1], candidates[i]] = [candidates[i] as Candidate, candidates[i - 1] as Candidate];
      }
      if (candidates.length > size) candidates.pop();
    }

    return candidates
      .map(({ position }) => ({ city: position.city, distanceKm: haversine(coords, position.coordinates) }))
      .filter(({ distanceKm }) => distanceKm <= maxKm)
      .sort((a, b) => a.distanceKm - b.distanceKm || a.city.id - b.city.id);
  }

  return { getDistance, getNearestCities };
}
