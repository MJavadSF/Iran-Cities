import { renderHook } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { getAllCities, getCities, searchCities, searchProvinces } from '../src/index';
import { useCitySearch, useProvinceSearch } from '../src/react';
import { createEditDistance } from '../src/search/edit-distance';
import { createLruCache } from '../src/search/lru-cache';
import { referenceSearch } from './support/reference-search';

const cities = getAllCities();
const ids = (list: readonly { id: number }[]) => list.map((item) => item.id);

const mistypedName = fc
  .record({
    city: fc.constantFrom(...cities),
    field: fc.constantFrom('fa' as const, 'en' as const),
    at: fc.nat(30),
    letter: fc.constantFrom(...'ابترنمیکaeinrt'.split('')),
    edit: fc.constantFrom('none', 'drop', 'replace', 'insert', 'prefix'),
  })
  .map(({ city, field, at, letter, edit }) => {
    const name = city[field];
    const i = at % name.length;
    if (edit === 'drop') return name.slice(0, i) + name.slice(i + 1);
    if (edit === 'replace') return name.slice(0, i) + letter + name.slice(i + 1);
    if (edit === 'insert') return name.slice(0, i) + letter + name.slice(i);
    if (edit === 'prefix') return name.slice(0, i + 1);
    return name;
  })
  .map((name) => name.replace(/[\s\u200c]+/g, ''));

describe('search engine', () => {
  it('returns the same results and order as a plain scan', () => {
    fc.assert(
      fc.property(
        mistypedName,
        fc.boolean(),
        fc.constantFrom('fa' as const, 'en' as const, 'both' as const),
        fc.constantFrom(1, 3, 8, 2000),
        (query, fuzzy, locale, limit) => {
          fc.pre(query.length > 0);
          const options = { fuzzy, locale, limit };
          const actual = searchCities(query, { ...options, keyboardFix: false });
          expect(ids(actual)).toEqual(ids(referenceSearch(cities, query, options)));
        },
      ),
      { numRuns: 150 },
    );
  }, 60_000);

  it('gives callers their own array on every call', () => {
    const first = searchCities('تهران');
    first.length = 0;
    expect(searchCities('تهران').length).toBeGreaterThan(0);
  });

  it('keeps options apart in the cache', () => {
    expect(searchCities('بندر', { limit: 2 })).toHaveLength(2);
    expect(searchCities('بندر', { limit: 4 })).toHaveLength(4);
    expect(searchCities('تهرن')).toEqual([]);
    expect(searchCities('تهرن', { fuzzy: true })[0]?.en).toBe('tehran');
  });

  it('handles very long queries', () => {
    expect(searchCities('ا'.repeat(500), { fuzzy: true })).toEqual([]);
    expect(searchCities('b'.repeat(40), { fuzzy: true, maxDistance: 9 })).toEqual([]);
  });
});

describe('province scope', () => {
  it('limits results to one province', () => {
    const results = searchCities('آباد', { province: 'yazd' });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((city) => city.provinceEn === 'yazd')).toBe(true);
  });

  it('lists every city of the province for an empty query', () => {
    expect(ids(searchCities('', { province: 'قم' }))).toEqual(ids(getCities('قم')));
    expect(searchCities('', { province: 'قم', emptyQuery: 'none' })).toEqual([]);
  });

  it('returns nothing for an unknown province', () => {
    expect(searchCities('تهران', { province: 'atlantis' })).toEqual([]);
  });

  it('accepts a province and a city in one query', () => {
    for (const query of ['اصفهان نجف آباد', 'نجف آباد، اصفهان', 'isfahan najafabad']) {
      expect(searchCities(query)[0]?.en).toBe('najafabad');
    }
    expect(searchCities('esfahan najafabd', { fuzzy: true })[0]?.en).toBe('najafabad');
  });
});

describe('search hooks', () => {
  it('forward keyboardFix and province', () => {
    const off = renderHook(() => useCitySearch('jivhk', { keyboardFix: false }));
    expect(off.result.current.results).toEqual([]);
    const on = renderHook(() => useCitySearch('jivhk'));
    expect(on.result.current.results[0]?.en).toBe('tehran');
    const provinces = renderHook(() => useProvinceSearch('jivhk', { keyboardFix: false }));
    expect(provinces.result.current.results).toEqual([]);
    const scoped = renderHook(() => useCitySearch('', { province: 'qom' }));
    expect(scoped.result.current.results).toHaveLength(getCities('qom').length);
  });
});

describe('search building blocks', () => {
  it('measures the distance to every prefix, with and without the bit-parallel path', () => {
    const short = createEditDistance('kitten').measure('sitting');
    expect(Array.from(short.slice(0, 8))).toEqual([6, 6, 5, 4, 3, 3, 2, 3]);
    const word = 'abcdefgh'.repeat(5);
    expect(createEditDistance(word).measure(`${word}xy`)[word.length + 2]).toBe(2);
    expect(createEditDistance(word).measure('z'.repeat(80))[80]).toBe(80);
    expect(createEditDistance('ab').measure('z'.repeat(80))[80]).toBe(80);
  });

  it('evicts the least recently used entry', () => {
    const cache = createLruCache<number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a');
    cache.set('c', 3);
    expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([1, undefined, 3]);
  });

  it('searches provinces', () => {
    expect(searchProvinces('خراسان')).toHaveLength(3);
  });
});
