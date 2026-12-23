import { normalize } from '../../src/normalize';
import type { FlatCity } from '../../src/types';

interface ReferenceOptions {
  locale: 'fa' | 'en' | 'both';
  fuzzy: boolean;
  limit: number;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost));
    }
    previous = current;
  }
  return previous[b.length]!;
}

function score(query: string, target: string, maxDistance: number): number {
  if (target === query) return 0;
  if (target.startsWith(query)) return 1;
  if (target.includes(query)) return 2;
  let best = Infinity;
  const whole = editDistance(query, target);
  if (maxDistance > 0 && whole <= maxDistance) best = 3 + whole;
  if (maxDistance > 0 && query.length >= 3 && target.length > query.length) {
    for (const end of [query.length - 1, query.length, query.length + 1]) {
      if (end >= target.length) continue;
      const prefix = editDistance(query, target.slice(0, end));
      if (prefix <= maxDistance) best = Math.min(best, 3.5 + prefix);
    }
  }
  return best;
}

export function referenceSearch(cities: readonly FlatCity[], text: string, options: ReferenceOptions): FlatCity[] {
  const query = normalize(text);
  const maxDistance = options.fuzzy ? Math.min(2, Math.floor(query.length / 3)) : 0;
  const compare = new Intl.Collator('fa').compare;
  return cities
    .map((city) => {
      const names = [
        { text: city.en, locale: 'en' },
        { text: city.fa, locale: 'fa' },
        ...city.aliases.map((alias) => ({ text: alias, locale: /[a-z]/i.test(alias) ? 'en' : 'fa' })),
      ].filter((name) => options.locale === 'both' || name.locale === options.locale);
      return { city, score: Math.min(...names.map((name) => score(query, normalize(name.text), maxDistance))) };
    })
    .filter((entry) => entry.score !== Infinity)
    .sort(
      (a, b) =>
        a.score - b.score ||
        Number(b.city.isCapital) - Number(a.city.isCapital) ||
        compare(a.city.fa, b.city.fa) ||
        a.city.id - b.city.id,
    )
    .slice(0, options.limit)
    .map((entry) => entry.city);
}
