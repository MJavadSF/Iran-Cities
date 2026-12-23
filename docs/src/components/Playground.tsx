import { useEffect, useMemo, useState } from 'react';
import {
  convertKeyboardLayout,
  getCityById,
  getDistance,
  getNearestCities,
  getProvincesList,
  searchCities,
} from '@code-plate/iran-cities';
import type { CoordinateConfidence, FlatCity } from '@code-plate/iran-cities';
import { getProvinceAt } from '@code-plate/iran-cities/boundaries';
import { CityCombobox } from '@code-plate/iran-cities/react/components';
import '@code-plate/iran-cities/components.css';
import { displayName, formatNumber, joinNames, localizeDigits } from '../lib/format';
import type { Lang } from '../lib/format';
import CodeSample, { CopyButton } from './CodeSample';
import IranMap from './IranMap';
import RoadSign from './RoadSign';

type Mode = 'search' | 'distance' | 'point';

interface State {
  mode: Mode;
  q: string;
  fuzzy: boolean;
  province: number;
  from: number;
  to: number;
  lat: number;
  lng: number;
}

const DEFAULTS: State = {
  mode: 'search',
  q: 'بندر',
  fuzzy: true,
  province: 0,
  from: 1126,
  to: 292,
  lat: 34.64,
  lng: 50.88,
};

const MODES: readonly Mode[] = ['search', 'distance', 'point'];
const CONFIDENCES: readonly CoordinateConfidence[] = ['high', 'medium', 'low'];

const TEXT = {
  en: {
    modes: { search: 'Search', distance: 'Distance', point: 'Point on map' },
    tools: 'Tool',
    query: 'City name',
    fuzzy: 'Accept typos',
    province: 'Province',
    all: 'All provinces',
    corrected: 'Read as',
    found: (n: string) => `${n} cities`,
    noResults: 'No city matches. Turn on “Accept typos” or pick all provinces.',
    from: 'From',
    to: 'To',
    straight: 'Straight-line distance in kilometres, not by road.',
    noCoordinates: 'One of these cities has no coordinates yet. Choose another.',
    choose: 'Choose two cities.',
    emptyCity: 'No city found',
    pointHint: 'Click the map to choose a point.',
    outside: 'This point is outside Iran.',
    nearest: 'Nearest cities',
    neighbors: 'Neighbors',
    confidence: 'Coordinate confidence',
    levels: { high: 'High', medium: 'Medium', low: 'Low' },
    share: 'Copy link to this state',
    km: 'km',
  },
  fa: {
    modes: { search: 'جستجو', distance: 'فاصله', point: 'نقطه روی نقشه' },
    tools: 'ابزار',
    query: 'نام شهر',
    fuzzy: 'غلط تایپی را بپذیر',
    province: 'استان',
    all: 'همه‌ی استان‌ها',
    corrected: 'خوانده شد',
    found: (n: string) => `${n} شهر`,
    noResults: 'شهری پیدا نشد. «غلط تایپی را بپذیر» را روشن کنید یا همه‌ی استان‌ها را انتخاب کنید.',
    from: 'از',
    to: 'تا',
    straight: 'فاصله‌ی هوایی به کیلومتر، نه مسیر جاده.',
    noCoordinates: 'یکی از این شهرها هنوز مختصات ندارد. شهر دیگری انتخاب کنید.',
    choose: 'دو شهر انتخاب کنید.',
    emptyCity: 'شهری پیدا نشد',
    pointHint: 'برای انتخاب نقطه، روی نقشه کلیک کنید.',
    outside: 'این نقطه بیرون از ایران است.',
    nearest: 'نزدیک‌ترین شهرها',
    neighbors: 'همسایه‌ها',
    confidence: 'دقت مختصات',
    levels: { high: 'بالا', medium: 'متوسط', low: 'پایین' },
    share: 'کپی لینک همین حالت',
    km: 'کیلومتر',
  },
};

function readState(search: string): Partial<State> {
  const params = new URLSearchParams(search);
  const state: Partial<State> = {};
  const mode = params.get('mode') as Mode | null;
  if (mode && MODES.includes(mode)) state.mode = mode;
  const q = params.get('q');
  if (q !== null) state.q = q;
  if (params.has('fuzzy')) state.fuzzy = params.get('fuzzy') !== 'false';
  for (const key of ['province', 'from', 'to', 'lat', 'lng'] as const) {
    const value = Number(params.get(key));
    if (params.get(key) && Number.isFinite(value)) state[key] = value;
  }
  return state;
}

function writeState({ mode, q, fuzzy, province, from, to, lat, lng }: State): string {
  const byMode: Record<Mode, Record<string, string | number | boolean>> = {
    search: { q, fuzzy, province },
    distance: { from, to },
    point: { lat, lng },
  };
  const params = new URLSearchParams({ mode });
  for (const [key, value] of Object.entries(byMode[mode])) params.set(key, String(value));
  return params.toString();
}

function quote(text: string): string {
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function describeKeyboardFix(q: string, fuzzy: boolean, results: readonly FlatCity[]): string | undefined {
  if (results.length === 0) return undefined;
  if (searchCities(q, { fuzzy, limit: 1, keyboardFix: false }).length > 0) return undefined;
  return convertKeyboardLayout(q, /[a-z]/i.test(q) ? 'fa' : 'en');
}

export default function Playground({ lang, only }: { lang: Lang; only?: Mode }) {
  const t = TEXT[lang];
  const dir = lang === 'fa' ? 'rtl' : 'ltr';
  const [state, setState] = useState<State>({ ...DEFAULTS, mode: only ?? DEFAULTS.mode });
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState<readonly CoordinateConfidence[]>(CONFIDENCES);
  const update = (patch: Partial<State>) => setState((current) => ({ ...current, ...patch }));

  useEffect(() => {
    if (!only) setState((current) => ({ ...current, ...readState(window.location.search) }));
    setReady(true);
  }, [only]);

  useEffect(() => {
    if (ready && !only) window.history.replaceState(null, '', `?${writeState(state)}`);
  }, [ready, only, state]);

  const provinces = useMemo(
    () => getProvincesList().sort((a, b) => displayName(a, lang).localeCompare(displayName(b, lang), lang)),
    [lang],
  );

  const { mode, q, fuzzy, province, from, to, lat, lng } = state;
  const scope = province || undefined;
  const found = searchCities(q, { fuzzy, province: scope, emptyQuery: 'none' });
  const corrected = describeKeyboardFix(q, fuzzy, found);
  const fromCity = getCityById(from);
  const toCity = getCityById(to);
  const distance = fromCity && toCity ? getDistance(from, to) : undefined;
  const pinned = getProvinceAt({ lat, lng });
  const nearest = getNearestCities({ lat, lng }, { limit: 5 });
  const neighborNames = provinces.filter((p) => pinned?.neighborIds.includes(p.id)).map((p) => displayName(p, lang));

  const code: Record<Mode, string> = {
    search: `import { searchCities } from '@code-plate/iran-cities';

searchCities(${quote(q)}, { fuzzy: ${fuzzy}${scope ? `, province: ${scope}` : ''} });
// ${found.length} results${found[0] ? `, first: ${found[0].nameEn} (id ${found[0].id})` : ''}`,
    distance: `import { getDistance } from '@code-plate/iran-cities';

getDistance(${from}, ${to});
// ${distance === undefined ? 'undefined' : `${distance.toFixed(1)} km: ${fromCity?.nameEn} to ${toCity?.nameEn}`}`,
    point: `import { getNearestCities } from '@code-plate/iran-cities';
import { getProvinceAt } from '@code-plate/iran-cities/boundaries';

const point = { lat: ${lat}, lng: ${lng} };

getProvinceAt(point);
// ${pinned ? `${pinned.nameEn} (id ${pinned.id})` : 'undefined'}
getNearestCities(point, { limit: 5 });
// ${nearest[0]?.city.nameEn}, ${nearest[0]?.distanceKm.toFixed(1)} km`,
  };

  const markers: Record<Mode, readonly FlatCity[]> = {
    search: found.slice(0, 60),
    distance: [fromCity, toCity].filter((city): city is FlatCity => !!city),
    point: [],
  };

  const route =
    mode === 'distance' && fromCity?.coordinates && toCity?.coordinates
      ? ([fromCity.coordinates, toCity.coordinates] as const)
      : undefined;

  return (
    <div className="playground not-content" data-mode={mode} data-embedded={only ? '' : undefined} dir={dir}>
      <div className="playground-panel">
        {only ? null : (
          <div className="segmented" role="group" aria-label={t.tools}>
            {MODES.map((m) => (
              <button type="button" key={m} aria-pressed={mode === m} onClick={() => update({ mode: m })}>
                {t.modes[m]}
              </button>
            ))}
          </div>
        )}

        {mode === 'search' ? (
          <>
            <label className="field">
              <span>{t.query}</span>
              <input type="text" dir="auto" value={q} onChange={(event) => update({ q: event.target.value })} />
            </label>
            <label className="field">
              <span>{t.province}</span>
              <select value={province} onChange={(event) => update({ province: Number(event.target.value) })}>
                <option value={0}>{t.all}</option>
                {provinces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {displayName(p, lang)}
                  </option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={fuzzy} onChange={(event) => update({ fuzzy: event.target.checked })} />
              {t.fuzzy}
            </label>
            <p className="result-summary" aria-live="polite">
              {found.length > 0 || !q ? t.found(formatNumber(found.length, lang)) : t.noResults}
              {corrected ? (
                <span>
                  {t.corrected}: <bdi>{corrected}</bdi>
                </span>
              ) : null}
            </p>
            <ol className="result-list" tabIndex={0} aria-label={t.query}>
              {found.slice(0, 40).map((city) => (
                <li key={city.id}>
                  <span>{displayName(city, lang)}</span>
                  <span>{lang === 'fa' ? city.provinceFa : city.provinceNameEn}</span>
                </li>
              ))}
            </ol>
          </>
        ) : null}

        {mode === 'distance' ? (
          <>
            {(['from', 'to'] as const).map((end) => (
              <CityCombobox
                key={end}
                label={t[end]}
                locale={lang}
                dir={dir}
                noResultsText={t.emptyCity}
                value={state[end] || null}
                onChange={(city) => update({ [end]: city?.id ?? 0 })}
              />
            ))}
            {distance === undefined ? (
              <p className="result-summary">{fromCity && toCity ? t.noCoordinates : t.choose}</p>
            ) : (
              <RoadSign
                rows={[{ fa: toCity?.fa ?? '', en: toCity?.nameEn ?? '', value: localizeDigits(String(Math.round(distance)), lang) }]}
              />
            )}
            <p className="hint">{t.straight}</p>
          </>
        ) : null}

        {mode === 'point' ? (
          <>
            <p className="hint">{t.pointHint}</p>
            {pinned ? (
              <>
                <RoadSign rows={[{ fa: pinned.fa, en: pinned.nameEn, value: localizeDigits(pinned.phoneCode, lang) }]} />
                <p className="hint">
                  {t.neighbors}: {joinNames(neighborNames, lang)}
                </p>
              </>
            ) : (
              <p className="result-summary">{t.outside}</p>
            )}
            <h2>{t.nearest}</h2>
            <ol className="result-list">
              {nearest.map(({ city, distanceKm }) => (
                <li key={city.id}>
                  <span>{displayName(city, lang)}</span>
                  <span>
                    {formatNumber(distanceKm, lang)} {t.km}
                  </span>
                </li>
              ))}
            </ol>
          </>
        ) : null}
      </div>

      <div className="playground-stage">
        <IranMap
          lang={lang}
          selectedId={mode === 'point' ? pinned?.id : mode === 'search' ? scope : undefined}
          neighborIds={mode === 'point' ? pinned?.neighborIds : undefined}
          markers={markers[mode]}
          route={route}
          pin={mode === 'point' ? { lat, lng } : undefined}
          colorByConfidence
          visibleConfidences={visible}
          onPoint={
            mode === 'point'
              ? (point) => update({ lat: Number(point.lat.toFixed(4)), lng: Number(point.lng.toFixed(4)) })
              : undefined
          }
          onSelect={mode === 'search' ? (id) => update({ province: id === province ? 0 : id }) : undefined}
        />
        <fieldset className="legend">
          <legend>{t.confidence}</legend>
          {CONFIDENCES.map((level) => (
            <label key={level} data-confidence={level}>
              <input
                type="checkbox"
                checked={visible.includes(level)}
                onChange={() =>
                  setVisible(visible.includes(level) ? visible.filter((l) => l !== level) : [...visible, level])
                }
              />
              {t.levels[level]}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="playground-code">
        <CodeSample code={code[mode]} lang={lang} />
        {only ? null : <CopyButton text={() => window.location.href} label={t.share} lang={lang} />}
      </div>
    </div>
  );
}
