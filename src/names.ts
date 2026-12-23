import { normalize } from './normalize';
import type { SearchDocument, SearchKey } from './search/search-index';
import type { City, FlatCity, Province } from './types';

const LATIN = /[a-z]/i;

export function cityKeys(city: City): SearchKey[] {
  const keys: SearchKey[] = [
    { value: normalize(city.en), locale: 'en' },
    { value: normalize(city.fa), locale: 'fa' },
  ];
  for (const alias of city.aliases) keys.push({ value: normalize(alias), locale: LATIN.test(alias) ? 'en' : 'fa' });
  return keys;
}

export function provinceKeys(province: Province): SearchKey[] {
  return [
    { value: normalize(province.en), locale: 'en' },
    { value: normalize(province.fa), locale: 'fa' },
  ];
}

function createPersianCompare(): (a: string, b: string) => number {
  try {
    return new Intl.Collator('fa').compare;
  } catch {
    return (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  }
}

export function rankCities(cities: readonly FlatCity[]): SearchDocument<FlatCity>[] {
  const compare = createPersianCompare();
  return cities
    .slice()
    .sort((a, b) => Number(b.isCapital) - Number(a.isCapital) || compare(a.fa, b.fa) || a.id - b.id)
    .map((city) => ({ item: city, keys: cityKeys(city), group: city.provinceId }));
}

export function rankProvinces(provinces: readonly Province[]): SearchDocument<Province>[] {
  const compare = createPersianCompare();
  return provinces
    .slice()
    .sort((a, b) => compare(a.fa, b.fa) || a.id - b.id)
    .map((province) => ({ item: province, keys: provinceKeys(province), group: province.id }));
}
