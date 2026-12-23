import { convertKeyboardLayout, guessKeyboardTarget } from '../keyboard';
import { normalize } from '../normalize';
import type { Locale, SearchOptions } from '../types';
import { createLruCache } from './lru-cache';
import { createSearchIndex } from './search-index';
import type { SearchDocument, SearchIndex } from './search-index';

const CACHE_CAPACITY = 128;
const CACHE_TEXT_LIMIT = 64;
const DEFAULT_MAX_DISTANCE = 2;
const LETTERS_PER_TYPO = 3;
const MAX_WORDS = 6;
const MIN_PART_LENGTH = 2;
const WORD_SEPARATOR = /[\s،,/|()]+/;

export interface EngineSource<T> {
  readonly items: readonly T[];
  documents(): readonly SearchDocument<T>[];
  findGroup?(name: string, fuzzy: boolean): number | undefined;
  groupOf?(item: T): number;
}

export interface SearchEngine<T> {
  search(text: string, options: SearchOptions | undefined, group?: number): T[];
}

interface Settings {
  readonly locale: Locale | 'both';
  readonly fuzzy: boolean;
  readonly maxDistance: number;
  readonly limit: number;
  readonly emptyQuery: 'all' | 'none';
  readonly keyboardFix: boolean;
  readonly group: number | undefined;
}

function resolveSettings(options: SearchOptions | undefined, group: number | undefined): Settings {
  const { limit, locale, fuzzy, maxDistance, emptyQuery, keyboardFix } = options ?? {};
  const wholeLimit = typeof limit === 'number' && limit > 0 ? Math.floor(limit) : 0;
  return {
    locale: locale ?? 'both',
    fuzzy: fuzzy ?? false,
    maxDistance: typeof maxDistance === 'number' && maxDistance >= 0 ? Math.floor(maxDistance) : DEFAULT_MAX_DISTANCE,
    limit: wholeLimit > 0 ? wholeLimit : Infinity,
    emptyQuery: emptyQuery === 'none' ? 'none' : 'all',
    keyboardFix: keyboardFix !== false,
    group,
  };
}

function cacheKey(text: string, settings: Settings): string {
  const { locale, fuzzy, maxDistance, limit, keyboardFix, group } = settings;
  return `${locale}|${fuzzy ? maxDistance : ''}|${limit}|${keyboardFix ? 1 : 0}|${group ?? ''}|${text}`;
}

export function createSearchEngine<T>(source: EngineSource<T>): SearchEngine<T> {
  const cache = createLruCache<readonly T[]>(CACHE_CAPACITY);
  let index: SearchIndex<T> | undefined;

  function lookup(text: string, settings: Settings, fuzzy: boolean): T[] {
    index ??= createSearchIndex(source.documents());
    return index.search({
      text,
      locale: settings.locale,
      maxDistance: fuzzy ? Math.min(settings.maxDistance, Math.floor(text.length / LETTERS_PER_TYPO)) : 0,
      limit: settings.limit,
      group: settings.group,
    });
  }

  function lookupByGroup(text: string, settings: Settings, fuzzy: boolean): T[] {
    if (!source.findGroup || settings.group !== undefined) return [];
    const words = text.split(WORD_SEPARATOR).filter(Boolean);
    if (words.length < 2 || words.length > MAX_WORDS) return [];
    for (let split = words.length - 1; split > 0; split--) {
      const head = normalize(words.slice(0, split).join(' '));
      const tail = normalize(words.slice(split).join(' '));
      for (const [groupName, itemName] of [[head, tail], [tail, head]] as const) {
        if (groupName.length < MIN_PART_LENGTH || itemName.length < MIN_PART_LENGTH) continue;
        const group = source.findGroup(groupName, fuzzy);
        if (group === undefined) continue;
        const results = lookup(itemName, { ...settings, group }, fuzzy);
        if (results.length > 0) return results;
      }
    }
    return [];
  }

  function listAll({ emptyQuery, group, limit }: Settings): T[] {
    if (emptyQuery === 'none') return [];
    const { items, groupOf } = source;
    const scoped = group === undefined || !groupOf ? items : items.filter((item) => groupOf(item) === group);
    return scoped.slice(0, limit);
  }

  function run(text: string, query: string, settings: Settings): T[] {
    const literal = lookup(query, settings, false);
    const { fuzzy } = settings;
    if (literal.length > 0) return fuzzy && literal.length < settings.limit ? lookup(query, settings, true) : literal;

    const byGroup = lookupByGroup(text, settings, false);
    if (byGroup.length > 0) return byGroup;

    const target = settings.keyboardFix ? guessKeyboardTarget(text) : undefined;
    const converted = target ? normalize(convertKeyboardLayout(text, target)) : '';
    const retry = target && converted && converted !== query ? { ...settings, locale: target } : undefined;
    if (retry) {
      const corrected = lookup(converted, retry, false);
      if (corrected.length > 0) return fuzzy ? lookup(converted, retry, true) : corrected;
    }
    if (!fuzzy) return [];

    const approximate = lookup(query, settings, true);
    if (approximate.length > 0) return approximate;
    const approximateByGroup = lookupByGroup(text, settings, true);
    if (approximateByGroup.length > 0) return approximateByGroup;
    return retry ? lookup(converted, retry, true) : [];
  }

  return {
    search(text, options, group) {
      const settings = resolveSettings(options, group);
      const query = normalize(text);
      if (!query) return listAll(settings);
      if (text.length > CACHE_TEXT_LIMIT) return run(text, query, settings);

      const key = cacheKey(text, settings);
      const cached = cache.get(key);
      if (cached) return cached.slice();
      const results = run(text, query, settings);
      cache.set(key, results);
      return results.slice();
    },
  };
}
