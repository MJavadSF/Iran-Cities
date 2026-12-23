import { useState } from 'react';
import { getCityById } from '@code-plate/iran-cities/lite';
import { CityCombobox, ProvinceCitySelect } from '@code-plate/iran-cities/lite/react/components';
import type { ProvinceCityValue } from '@code-plate/iran-cities/lite/react/components';
import '@code-plate/iran-cities/components.css';
import { displayName } from '../lib/format';
import type { Lang } from '../lib/format';
import CodeSample from './CodeSample';

const TEXT = {
  en: {
    province: 'Province',
    city: 'City',
    pickProvince: 'Choose a province',
    pickCity: 'Choose a city',
    search: 'Or search all cities',
    placeholder: 'Tabriz',
    empty: 'No city found',
  },
  fa: {
    province: 'استان',
    city: 'شهر',
    pickProvince: 'انتخاب استان',
    pickCity: 'انتخاب شهر',
    search: 'یا بین همه‌ی شهرها جستجو کنید',
    placeholder: 'تبریز',
    empty: 'شهری پیدا نشد',
  },
};

export default function FormDemo({ lang }: { lang: Lang }) {
  const t = TEXT[lang];
  const dir = lang === 'fa' ? 'rtl' : 'ltr';
  const [value, setValue] = useState<ProvinceCityValue>({ provinceId: 7, cityId: 292 });
  const city = value.cityId === undefined ? undefined : getCityById(value.cityId);
  const comment = city ? `  // ${displayName(city, 'en')}, ${city.provinceNameEn}` : '';
  const code = `import { ProvinceCitySelect } from '@code-plate/iran-cities/lite/react/components';
import '@code-plate/iran-cities/components.css';

const value = {
  provinceId: ${value.provinceId ?? 'undefined'},
  cityId: ${value.cityId ?? 'undefined'},${comment}
};

<ProvinceCitySelect
  value={value}
  onChange={setValue}
  locale="${lang}"
  dir="${dir}"
/>`;

  return (
    <div className="form-demo not-content">
      <div className="form-demo-fields">
        <ProvinceCitySelect
          value={value}
          onChange={setValue}
          locale={lang}
          dir={dir}
          layout="column"
          provinceLabel={t.province}
          cityLabel={t.city}
          provincePlaceholder={t.pickProvince}
          cityPlaceholder={t.pickCity}
        />
        <CityCombobox
          label={t.search}
          placeholder={t.placeholder}
          noResultsText={t.empty}
          locale={lang}
          dir={dir}
          value={value.cityId ?? null}
          onChange={(next) => setValue(next ? { provinceId: next.provinceId, cityId: next.id } : {})}
        />
      </div>
      <CodeSample code={code} lang={lang} />
    </div>
  );
}
