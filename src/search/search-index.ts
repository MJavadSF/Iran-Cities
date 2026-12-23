import type { Locale } from '../types';
import { createEditDistance } from './edit-distance';

export interface SearchKey {
  readonly value: string;
  readonly locale: Locale;
}

export interface SearchDocument<T> {
  readonly item: T;
  readonly keys: readonly SearchKey[];
  readonly group: number;
}

export interface IndexQuery {
  readonly text: string;
  readonly locale: Locale | 'both';
  readonly maxDistance: number;
  readonly limit: number;
  readonly group?: number;
}

export interface SearchIndex<T> {
  search(query: IndexQuery): T[];
}

const EXACT = 0;
const PREFIX = 1;
const SUBSTRING = 2;
const NO_MATCH = -1;

const TYPO_BASE = 6;
const PREFIX_TYPO_BASE = 7;

function characterMask(text: string): number {
  let mask = 0;
  for (let i = 0; i < text.length; i++) mask |= 1 << (text.charCodeAt(i) & 31);
  return mask;
}

function countBits(value: number): number {
  let bits = value - ((value >>> 1) & 0x55555555);
  bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
  return Math.imul((bits + (bits >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

function literalRank(query: string, target: string): number {
  const position = target.indexOf(query);
  if (position < 0) return NO_MATCH;
  if (position > 0) return SUBSTRING;
  return target.length === query.length ? EXACT : PREFIX;
}

export function createSearchIndex<T>(documents: readonly SearchDocument<T>[]): SearchIndex<T> {
  const values: string[] = [];
  const locales: Locale[] = [];
  const masks: number[] = [];
  const offsets: number[] = [0];

  for (const { keys } of documents) {
    for (const { value, locale } of keys) {
      if (!value) continue;
      values.push(value);
      locales.push(locale);
      masks.push(characterMask(value));
    }
    offsets.push(values.length);
  }

  function matchLiterally(query: IndexQuery, matched: Uint8Array): T[][] {
    const { text, locale, group } = query;
    const mask = characterMask(text);
    const buckets: T[][] = [[], [], []];
    for (let d = 0; d < documents.length; d++) {
      const document = documents[d] as SearchDocument<T>;
      if (group !== undefined && document.group !== group) continue;
      let best = NO_MATCH;
      for (let k = offsets[d] as number; k < (offsets[d + 1] as number); k++) {
        if ((mask & ~(masks[k] as number)) !== 0) continue;
        if (locale !== 'both' && locales[k] !== locale) continue;
        const rank = literalRank(text, values[k] as string);
        if (rank !== NO_MATCH && (best === NO_MATCH || rank < best)) best = rank;
        if (best === EXACT) break;
      }
      if (best === NO_MATCH) continue;
      matched[d] = 1;
      (buckets[best] as T[]).push(document.item);
    }
    return buckets;
  }

  function matchWithTypos(query: IndexQuery, matched: Uint8Array): T[][] {
    const { text, locale, group, maxDistance } = query;
    const mask = characterMask(text);
    const distance = createEditDistance(text);
    const length = text.length;
    const buckets: T[][] = [];
    for (let d = 0; d < documents.length; d++) {
      if (matched[d] === 1) continue;
      const document = documents[d] as SearchDocument<T>;
      if (group !== undefined && document.group !== group) continue;
      let best = Infinity;
      for (let k = offsets[d] as number; k < (offsets[d + 1] as number); k++) {
        if (countBits(mask & ~(masks[k] as number)) > maxDistance) continue;
        if (locale !== 'both' && locales[k] !== locale) continue;
        const target = values[k] as string;
        if (length - target.length > maxDistance) continue;
        const distances = distance.measure(target);
        const whole = distances[target.length] as number;
        if (whole <= maxDistance) best = Math.min(best, TYPO_BASE + whole * 2);
        if (length < 3 || target.length <= length) continue;
        for (let end = length - 1; end <= length + 1 && end < target.length; end++) {
          const prefix = distances[end] as number;
          if (prefix <= maxDistance) best = Math.min(best, PREFIX_TYPO_BASE + prefix * 2);
        }
      }
      if (best !== Infinity) (buckets[best] ??= []).push(document.item);
    }
    return buckets;
  }

  function collect(buckets: readonly (readonly T[] | undefined)[], limit: number, results: T[]): void {
    for (let b = 0; b < buckets.length; b++) {
      for (const item of buckets[b] ?? []) {
        if (results.length >= limit) return;
        results.push(item);
      }
    }
  }

  return {
    search(query) {
      const matched = new Uint8Array(documents.length);
      const results: T[] = [];
      collect(matchLiterally(query, matched), query.limit, results);
      if (query.maxDistance > 0 && results.length < query.limit) {
        collect(matchWithTypos(query, matched), query.limit, results);
      }
      return results;
    },
  };
}
