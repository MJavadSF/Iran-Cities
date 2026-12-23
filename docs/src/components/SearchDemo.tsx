import { useState } from 'react';
import { searchCities } from '@code-plate/iran-cities/lite';
import { displayName } from '../lib/format';
import type { Lang } from '../lib/format';

const EXAMPLES = [
  { query: 'تهرن', en: 'A missing letter', fa: 'یک حرف جاافتاده' },
  { query: 'jivhk', en: 'Tehran, typed on an English keyboard', fa: 'تهران با کیبورد انگلیسی' },
  { query: 'اصفهان نجف آباد', en: 'Province and city together', fa: 'استان و شهر با هم' },
  { query: 'كرمانشاه', en: 'The Arabic letter ك', fa: 'حرف ك عربی' },
  { query: 'bandar abas', en: 'English spelling with a typo', fa: 'املای انگلیسی با غلط' },
];

const TEXT = {
  en: { label: 'Type a city name', empty: 'No city matches this text.', examples: 'Example searches' },
  fa: { label: 'نام یک شهر را بنویسید', empty: 'شهری با این متن پیدا نشد.', examples: 'نمونه‌های جستجو' },
};

export default function SearchDemo({ lang }: { lang: Lang }) {
  const t = TEXT[lang];
  const [query, setQuery] = useState('تهرن');
  const results = searchCities(query, { fuzzy: true, limit: 5, emptyQuery: 'none' });

  return (
    <div className="search-demo">
      <div className="examples" role="group" aria-label={t.examples}>
        {EXAMPLES.map((example) => (
          <button
            type="button"
            key={example.query}
            aria-pressed={query === example.query}
            onClick={() => setQuery(example.query)}
          >
            <bdi>{example.query}</bdi>
            <span>{example[lang]}</span>
          </button>
        ))}
      </div>
      <div className="search-results">
        <label className="field">
          <span>{t.label}</span>
          <input type="text" dir="auto" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <ol aria-live="polite">
          {results.map((city) => (
            <li key={city.id}>
              <span>{displayName(city, lang)}</span>
              <span>{lang === 'fa' ? city.provinceFa : city.provinceNameEn}</span>
            </li>
          ))}
        </ol>
        {results.length === 0 ? <p>{t.empty}</p> : null}
      </div>
    </div>
  );
}
