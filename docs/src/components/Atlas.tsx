import { useState } from 'react';
import { getCapital, getCityById, getNeighborProvinces, getProvinceById, getProvincesList } from '@code-plate/iran-cities';
import { CityCombobox } from '@code-plate/iran-cities/react/components';
import '@code-plate/iran-cities/components.css';
import { displayName, formatNumber, localizeDigits } from '../lib/format';
import type { Lang } from '../lib/format';
import IranMap from './IranMap';
import RoadSign from './RoadSign';

const INITIAL = { provinceId: 7, cityId: 292 as number | null };

const TEXT = {
  en: {
    search: 'Find a city',
    placeholder: 'Shiraz, or najafabad isfahan',
    empty: 'No city found. Try fewer letters.',
    province: 'Province',
    capital: 'Capital',
    code: 'Area code',
    cities: 'Cities',
    neighbors: 'Neighbors',
  },
  fa: {
    search: 'یک شهر پیدا کنید',
    placeholder: 'شیراز، یا اصفهان نجف آباد',
    empty: 'شهری پیدا نشد. حروف کمتری بنویسید.',
    province: 'استان',
    capital: 'مرکز استان',
    code: 'کد تلفن',
    cities: 'تعداد شهر',
    neighbors: 'همسایه‌ها',
  },
};

export default function Atlas({ lang, children }: { lang: Lang; children?: React.ReactNode }) {
  const t = TEXT[lang];
  const [{ provinceId, cityId }, setSelection] = useState(INITIAL);
  const province = getProvinceById(provinceId);
  const city = cityId === null ? undefined : getCityById(cityId);
  const capital = getCapital(provinceId);
  const neighbors = getNeighborProvinces(provinceId);
  const provinces = getProvincesList().sort((a, b) => displayName(a, lang).localeCompare(displayName(b, lang), lang));
  const selectProvince = (id: number) => setSelection({ provinceId: id, cityId: null });
  if (!province || !capital) return null;

  return (
    <div className="atlas">
      <div className="atlas-panel">
        {children}
        <div className="atlas-fields">
          <CityCombobox
            label={t.search}
            placeholder={t.placeholder}
            noResultsText={t.empty}
            locale={lang}
            dir={lang === 'fa' ? 'rtl' : 'ltr'}
            limit={6}
            value={cityId}
            onChange={(next) => setSelection({ provinceId: next?.provinceId ?? provinceId, cityId: next?.id ?? null })}
          />
          <label className="field">
            <span>{t.province}</span>
            <select value={provinceId} onChange={(event) => selectProvince(Number(event.target.value))}>
              {provinces.map((p) => (
                <option key={p.id} value={p.id}>
                  {displayName(p, lang)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <RoadSign rows={[{ fa: province.fa, en: province.nameEn, value: localizeDigits(province.phoneCode, lang) }]}>
          <dl className="road-sign-facts">
            <div>
              <dt>{t.capital}</dt>
              <dd>{displayName(capital, lang)}</dd>
            </div>
            <div>
              <dt>{t.cities}</dt>
              <dd>{formatNumber(province.cities.length, lang)}</dd>
            </div>
          </dl>
        </RoadSign>
        <div className="neighbors" role="group" aria-label={t.neighbors}>
          {neighbors.map((neighbor) => (
            <button type="button" key={neighbor.id} onClick={() => selectProvince(neighbor.id)}>
              {displayName(neighbor, lang)}
            </button>
          ))}
        </div>
      </div>
      <IranMap
        lang={lang}
        selectedId={provinceId}
        neighborIds={province.neighborIds}
        markers={[city ?? capital]}
        onSelect={selectProvince}
      />
    </div>
  );
}
