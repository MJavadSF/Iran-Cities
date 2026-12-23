import { deepFreeze } from './freeze';
import type { City, CityId, CityKey, FlatCity, Province } from './types';

export interface RawCity {
  'city-id': number;
  'city-en': string;
  'city-fa': string;
  'name-en'?: string;
  lat?: number;
  lng?: number;
  'coord-confidence'?: 'medium' | 'low';
  aliases?: string[];
  'legacy-slugs'?: string[];
  primary?: boolean;
}

export interface RawProvince {
  'province-id': number;
  'province-en': string;
  'province-fa': string;
  'phone-code': string;
  'capital-city-id': number;
  'name-en': string;
  neighbors: number[];
  cities: RawCity[];
}

export interface Dataset {
  readonly provinces: readonly Province[];
  readonly cities: readonly FlatCity[];
  readonly primaryIds: ReadonlySet<CityId>;
  readonly legacySlugs: readonly (readonly [CityKey, CityId])[];
}

const LOWERCASE_WORDS = new Set(['va', 'and', 'o']);

export function displayNameFromSlug(slug: string): string {
  const parts = slug.split('-').filter(Boolean);
  let out = '';
  for (const part of parts) {
    if ((part === 'e' || part === 'ye') && out) {
      out += `-${part}`;
      continue;
    }
    const word = LOWERCASE_WORDS.has(part) && out ? part : part.charAt(0).toUpperCase() + part.slice(1);
    out += out ? ` ${word}` : word;
  }
  return out;
}

function toCity(raw: RawCity, province: RawProvince): City {
  const city: { -readonly [K in keyof City]: City[K] } = {
    id: raw['city-id'],
    isCapital: raw['city-id'] === province['capital-city-id'],
    en: raw['city-en'],
    fa: raw['city-fa'],
    nameEn: raw['name-en'] ?? displayNameFromSlug(raw['city-en']),
    slug: `${province['province-en']}/${raw['city-en']}`,
    aliases: raw.aliases ? [...raw.aliases] : [],
  };
  if (typeof raw.lat === 'number' && typeof raw.lng === 'number') {
    city.coordinates = { lat: raw.lat, lng: raw.lng, confidence: raw['coord-confidence'] ?? 'high' };
  }
  return city;
}

function toProvince(raw: RawProvince): Province {
  return {
    id: raw['province-id'],
    en: raw['province-en'],
    fa: raw['province-fa'],
    nameEn: raw['name-en'],
    phoneCode: raw['phone-code'],
    capitalId: raw['capital-city-id'],
    neighborIds: [...raw.neighbors],
    cities: raw.cities.map((city) => toCity(city, raw)),
  };
}

function toFlatCity(city: City, province: Province): FlatCity {
  return {
    ...city,
    provinceId: province.id,
    provinceEn: province.en,
    provinceFa: province.fa,
    provinceNameEn: province.nameEn,
    phoneCode: province.phoneCode,
  };
}

export function buildDataset(rawProvinces: readonly RawProvince[]): Dataset {
  const provinces = rawProvinces.map(toProvince);
  const cities: FlatCity[] = [];
  for (const province of provinces) {
    for (const city of province.cities) cities.push(toFlatCity(city, province));
  }

  const primaryIds = new Set<CityId>();
  const legacySlugs: [CityKey, CityId][] = [];
  for (const province of rawProvinces) {
    for (const city of province.cities) {
      if (city.primary) primaryIds.add(city['city-id']);
      for (const slug of city['legacy-slugs'] ?? []) legacySlugs.push([slug, city['city-id']]);
    }
  }

  deepFreeze(provinces);
  deepFreeze(cities);
  return { provinces, cities, primaryIds, legacySlugs };
}
