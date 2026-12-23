import { useMemo, useState } from 'react';
import { getAllCities, getProvincesList, searchCities } from '@code-plate/iran-cities';
import type { FlatCity } from '@code-plate/iran-cities';
import { displayName, formatNumber, localizeDigits } from '../lib/format';
import type { Lang } from '../lib/format';

const PAGE_SIZE = 20;

type Coverage = 'all' | 'high' | 'medium' | 'low' | 'none';

const COVERAGES: readonly Coverage[] = ['all', 'high', 'medium', 'low', 'none'];

const TEXT = {
  en: {
    search: 'City name',
    province: 'Province',
    all: 'All provinces',
    coordinates: 'Coordinates',
    coverage: { all: 'All', high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence', none: 'Missing' },
    columns: ['ID', 'Persian name', 'English name', 'Province', 'Area code', 'Latitude, longitude'],
    count: (n: string) => `${n} cities`,
    empty: 'No city matches these filters. Clear one of them.',
    previous: 'Previous',
    next: 'Next',
    page: (page: string, total: string) => `Page ${page} of ${total}`,
    caption: 'All cities in the package',
  },
  fa: {
    search: 'نام شهر',
    province: 'استان',
    all: 'همه‌ی استان‌ها',
    coordinates: 'مختصات',
    coverage: { all: 'همه', high: 'دقت بالا', medium: 'دقت متوسط', low: 'دقت پایین', none: 'بدون مختصات' },
    columns: ['شناسه', 'نام فارسی', 'نام انگلیسی', 'استان', 'کد تلفن', 'عرض و طول جغرافیایی'],
    count: (n: string) => `${n} شهر`,
    empty: 'شهری با این فیلترها نیست. یکی از فیلترها را پاک کنید.',
    previous: 'قبلی',
    next: 'بعدی',
    page: (page: string, total: string) => `صفحه‌ی ${page} از ${total}`,
    caption: 'همه‌ی شهرهای پکیج',
  },
};

function hasCoverage(city: FlatCity, coverage: Coverage): boolean {
  if (coverage === 'all') return true;
  return (city.coordinates?.confidence ?? 'none') === coverage;
}

export default function CityTable({ lang }: { lang: Lang }) {
  const t = TEXT[lang];
  const [query, setQuery] = useState('');
  const [province, setProvince] = useState(0);
  const [coverage, setCoverage] = useState<Coverage>('all');
  const [page, setPage] = useState(0);

  const provinces = useMemo(
    () => getProvincesList().sort((a, b) => displayName(a, lang).localeCompare(displayName(b, lang), lang)),
    [lang],
  );
  const rows = useMemo(() => {
    const source = query || province ? searchCities(query, { fuzzy: true, province: province || undefined }) : getAllCities();
    return source.filter((city) => hasCoverage(city, coverage));
  }, [query, province, coverage]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const filter = (apply: () => void) => {
    apply();
    setPage(0);
  };

  return (
    <div className="city-table not-content" dir={lang === 'fa' ? 'rtl' : 'ltr'}>
      <div className="city-table-filters">
        <label className="field">
          <span>{t.search}</span>
          <input type="text" dir="auto" value={query} onChange={(event) => filter(() => setQuery(event.target.value))} />
        </label>
        <label className="field">
          <span>{t.province}</span>
          <select value={province} onChange={(event) => filter(() => setProvince(Number(event.target.value)))}>
            <option value={0}>{t.all}</option>
            {provinces.map((p) => (
              <option key={p.id} value={p.id}>
                {displayName(p, lang)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t.coordinates}</span>
          <select value={coverage} onChange={(event) => filter(() => setCoverage(event.target.value as Coverage))}>
            {COVERAGES.map((c) => (
              <option key={c} value={c}>
                {t.coverage[c]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="city-table-scroll" tabIndex={0} role="region" aria-label={t.caption}>
        <table>
          <thead>
            <tr>
              {t.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((city) => (
              <tr key={city.id}>
                <td>{localizeDigits(String(city.id), lang)}</td>
                <td lang="fa">{city.fa}</td>
                <td lang="en">{city.nameEn}</td>
                <td>{lang === 'fa' ? city.provinceFa : city.provinceNameEn}</td>
                <td>
                  <bdi>{localizeDigits(city.phoneCode, lang)}</bdi>
                </td>
                <td>
                  {city.coordinates ? (
                    <bdi dir="ltr">
                      {city.coordinates.lat.toFixed(4)}, {city.coordinates.lng.toFixed(4)}
                    </bdi>
                  ) : (
                    t.coverage.none
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p>{t.empty}</p> : null}
      </div>
      <div className="city-table-pages">
        <span aria-live="polite">{t.count(formatNumber(rows.length, lang))}</span>
        <span>{t.page(formatNumber(current + 1, lang), formatNumber(pages, lang))}</span>
        <button type="button" className="button button-quiet" disabled={current === 0} onClick={() => setPage(current - 1)}>
          {t.previous}
        </button>
        <button
          type="button"
          className="button button-quiet"
          disabled={current >= pages - 1}
          onClick={() => setPage(current + 1)}
        >
          {t.next}
        </button>
      </div>
    </div>
  );
}
