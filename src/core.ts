import { buildDataset } from './dataset';
import type { RawProvince } from './dataset';
import { cityKeys, provinceKeys, rankCities, rankProvinces } from './names';
import { normalize } from './normalize';
import { createSearchEngine } from './search/engine';
import type {
  City,
  CityId,
  CityKey,
  FlatCity,
  IranCities,
  Province,
  ProvinceId,
  ProvinceListItem,
  Query,
  SearchOptions,
  Stats,
} from './types';

const MIN_PROVINCE_PREFIX = 3;
const NO_CITIES: readonly FlatCity[] = Object.freeze([]);

function toText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function isPresent(value: Query | null | undefined): value is Query {
  return value !== undefined && value !== null && toText(value).trim() !== '';
}

function toId(query: Query): number | undefined {
  if (typeof query === 'number') return Number.isInteger(query) ? query : undefined;
  const text = normalize(toText(query));
  return /^\d+$/.test(text) ? Number(text) : undefined;
}

export function createApi(rawProvinces: readonly RawProvince[]): IranCities {
  const { provinces, cities, primaryIds, legacySlugs } = buildDataset(rawProvinces);

  const provinceById = new Map<ProvinceId, Province>();
  const provinceByPhoneCode = new Map<string, Province>();
  const provinceByName = new Map<string, Province>();
  for (const province of provinces) {
    provinceById.set(province.id, province);
    provinceByPhoneCode.set(province.phoneCode, province);
    for (const { value } of provinceKeys(province)) {
      if (!provinceByName.has(value)) provinceByName.set(value, province);
    }
  }

  const cityById = new Map<CityId, FlatCity>();
  const cityBySlug = new Map<CityKey, FlatCity>();
  for (const city of cities) {
    cityById.set(city.id, city);
    cityBySlug.set(city.slug, city);
  }
  for (const [slug, id] of legacySlugs) {
    const city = cityById.get(id);
    if (city && !cityBySlug.has(slug)) cityBySlug.set(slug, city);
  }

  const capitals = provinces.map((province) => cityById.get(province.capitalId) as FlatCity);
  const stats: Stats = Object.freeze({ provinceCount: provinces.length, cityCount: cities.length });

  let citiesByName: Map<string, readonly FlatCity[]> | undefined;

  function getNameIndex(): Map<string, readonly FlatCity[]> {
    if (citiesByName) return citiesByName;
    const groups = new Map<string, FlatCity[]>();
    for (const city of cities) {
      for (const { value } of cityKeys(city)) {
        const group = groups.get(value);
        if (!group) groups.set(value, [city]);
        else if (!group.includes(city)) group.push(city);
      }
    }
    for (const group of groups.values()) Object.freeze(group.sort((a, b) => a.id - b.id));
    citiesByName = groups;
    return groups;
  }

  function pickPreferred(sameName: readonly FlatCity[]): FlatCity | undefined {
    return (
      sameName.find((city) => city.isCapital) ?? sameName.find((city) => primaryIds.has(city.id)) ?? sameName[0]
    );
  }

  const provinceEngine = createSearchEngine<Province>({
    items: provinces,
    documents: () => rankProvinces(provinces),
  });

  function findProvinceId(name: string, fuzzy: boolean): ProvinceId | undefined {
    const exact = provinceByName.get(name);
    if (exact) return exact.id;
    if (name.length < MIN_PROVINCE_PREFIX) return undefined;
    let found: Province | undefined;
    for (const [key, province] of provinceByName) {
      if (!key.startsWith(name) || province === found) continue;
      if (found) return undefined;
      found = province;
    }
    if (found || !fuzzy) return found?.id;
    return provinceEngine.search(name, { fuzzy, limit: 1, keyboardFix: false })[0]?.id;
  }

  const cityEngine = createSearchEngine<FlatCity>({
    items: cities,
    documents: () => rankCities(cities),
    findGroup: findProvinceId,
    groupOf: (city) => city.provinceId,
  });

  function getProvinces(): readonly Province[] {
    return provinces;
  }

  function getProvincesList(): ProvinceListItem[] {
    return provinces.map(({ id, en, fa, nameEn, phoneCode, capitalId }) => ({
      id,
      en,
      fa,
      nameEn,
      phoneCode,
      capitalId,
    }));
  }

  function getProvinceById(id: ProvinceId): Province | undefined {
    return provinceById.get(Number(id));
  }

  function getProvince(query: Query): Province | undefined {
    if (!isPresent(query)) return undefined;
    const id = toId(query);
    return id === undefined ? provinceByName.get(normalize(toText(query))) : provinceById.get(id);
  }

  function getCities(provinceQuery: Query): readonly City[] {
    return getProvince(provinceQuery)?.cities ?? NO_CITIES;
  }

  function getAllCities(): readonly FlatCity[] {
    return cities;
  }

  function getCityById(id: CityId): FlatCity | undefined {
    return cityById.get(Number(id));
  }

  function getCityBySlug(slug: CityKey): FlatCity | undefined {
    return cityBySlug.get(toText(slug).trim());
  }

  function getCitiesByName(cityQuery: string): readonly FlatCity[] {
    const name = normalize(toText(cityQuery));
    return (name && getNameIndex().get(name)) || NO_CITIES;
  }

  function getCity(cityQuery: Query, provinceQuery?: Query): FlatCity | undefined {
    if (!isPresent(cityQuery)) return undefined;
    const id = toId(cityQuery);
    if (!isPresent(provinceQuery)) {
      return id === undefined ? pickPreferred(getCitiesByName(toText(cityQuery))) : cityById.get(id);
    }
    const province = getProvince(provinceQuery);
    if (!province) return undefined;
    if (id === undefined) {
      return getCitiesByName(toText(cityQuery)).find((city) => city.provinceId === province.id);
    }
    const city = cityById.get(id);
    return city?.provinceId === province.id ? city : undefined;
  }

  function isAmbiguousCityName(cityQuery: string): boolean {
    return getCitiesByName(cityQuery).length > 1;
  }

  function getProvinceOfCity(cityQuery: Query): Province | undefined {
    const city = getCity(cityQuery);
    return city && provinceById.get(city.provinceId);
  }

  function getCapital(provinceQuery: Query): FlatCity | undefined {
    const province = getProvince(provinceQuery);
    return province && cityById.get(province.capitalId);
  }

  function getCapitals(): FlatCity[] {
    return capitals.slice();
  }

  function getProvinceByPhoneCode(code: string | number): Province | undefined {
    let digits = normalize(toText(code)).replace(/^\+/, '').replace(/^0+/, '');
    if (digits.length > 2 && digits.startsWith('98')) digits = digits.slice(2).replace(/^0+/, '');
    if (!/^\d+$/.test(digits)) return undefined;
    return provinceByPhoneCode.get(`0${digits}`);
  }

  function searchProvinces(query: string, options?: SearchOptions): Province[] {
    return provinceEngine.search(toText(query), options);
  }

  function searchCities(query: string, options?: SearchOptions): FlatCity[] {
    const scope = options?.province;
    if (!isPresent(scope)) return cityEngine.search(toText(query), options);
    const province = getProvince(scope);
    return province ? cityEngine.search(toText(query), options, province.id) : [];
  }

  function getNeighborProvinces(provinceQuery: Query): Province[] {
    const province = getProvince(provinceQuery);
    return province ? province.neighborIds.map((id) => provinceById.get(id) as Province) : [];
  }

  function areNeighborProvinces(a: Query, b: Query): boolean {
    const first = getProvince(a);
    const second = getProvince(b);
    return !!first && !!second && first.neighborIds.includes(second.id);
  }

  function getStats(): Stats {
    return stats;
  }

  return {
    getProvinces,
    getProvincesList,
    getProvinceById,
    getProvince,
    getCities,
    getAllCities,
    getCityById,
    getCityBySlug,
    getCity,
    getCitiesByName,
    isAmbiguousCityName,
    getProvinceOfCity,
    getCapital,
    getCapitals,
    getProvinceByPhoneCode,
    searchProvinces,
    searchCities,
    getNeighborProvinces,
    areNeighborProvinces,
    getStats,
  };
}
