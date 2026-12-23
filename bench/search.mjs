import { performance } from 'node:perf_hooks';
import * as api from '../dist/index.mjs';
import { getProvinceAt } from '../dist/boundaries.mjs';

const cities = api.getAllCities();
const located = cities.filter((city) => city.coordinates);
const names = cities.map((city) => city.fa);
const keystrokes = names.flatMap((name) => Array.from(name, (_, i) => name.slice(0, i + 1)));
const typos = names.filter((name) => name.length > 4).map((name) => name.slice(0, 2) + name.slice(3));

const scenarios = {
  'typing, limit 8': [keystrokes, (q) => api.searchCities(q, { limit: 8 })],
  'typing, fuzzy, limit 8': [keystrokes, (q) => api.searchCities(q, { fuzzy: true, limit: 8 })],
  'typos, fuzzy, limit 8': [typos, (q) => api.searchCities(q, { fuzzy: true, limit: 8 })],
  'repeated queries, fuzzy': [typos.slice(0, 20), (q) => api.searchCities(q, { fuzzy: true, limit: 8 })],
  'getCity(name)': [names, (q) => api.getCity(q)],
  'getCity(name, province)': [cities, (city) => api.getCity(city.fa, city.provinceId)],
  'getNearestCities, limit 5': [located, (city) => api.getNearestCities(city.coordinates, { limit: 5 })],
  'getProvinceAt': [located, (city) => getProvinceAt(city.coordinates)],
};

const MIN_CALLS = 6000;
const results = Object.entries(scenarios).map(([scenario, [inputs, run]]) => {
  for (const input of inputs) run(input);
  const rounds = Math.ceil(MIN_CALLS / inputs.length);
  const start = performance.now();
  for (let round = 0; round < rounds; round++) for (const input of inputs) run(input);
  const microseconds = ((performance.now() - start) * 1000) / (rounds * inputs.length);
  return { scenario, 'µs per call': Number(microseconds.toFixed(2)) };
});

console.table(results);
