import { memo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { getProvinceById } from '@code-plate/iran-cities';
import type { CoordinateConfidence, FlatCity, LatLng } from '@code-plate/iran-cities';
import { displayName } from '../lib/format';
import type { Lang } from '../lib/format';
import { MAP_HEIGHT, MAP_WIDTH, cityDots, project, provincePaths, unproject } from '../lib/projection';

const CONFIDENCES: readonly CoordinateConfidence[] = ['high', 'medium', 'low'];

const TEXT = {
  en: { map: 'Map of Iran and its 31 provinces', gulf: 'Persian Gulf', caspian: 'Caspian Sea', oman: 'Gulf of Oman' },
  fa: { map: 'نقشه‌ی ایران و ۳۱ استان آن', gulf: 'خلیج فارس', caspian: 'دریای خزر', oman: 'دریای عمان' },
};

interface Props {
  lang: Lang;
  selectedId?: number;
  neighborIds?: readonly number[];
  markers?: readonly FlatCity[];
  route?: readonly [LatLng, LatLng];
  pin?: LatLng;
  colorByConfidence?: boolean;
  visibleConfidences?: readonly CoordinateConfidence[];
  onSelect?: (provinceId: number) => void;
  onPoint?: (point: LatLng) => void;
}

const Dots = memo(function Dots({ colored, visible }: { colored: boolean; visible: readonly CoordinateConfidence[] }) {
  return (
    <g className="map-dots" data-colored={colored ? '' : undefined}>
      {CONFIDENCES.filter((c) => visible.includes(c)).map((c) => (
        <path key={c} d={cityDots[c]} data-confidence={c} />
      ))}
    </g>
  );
});

export default function IranMap({
  lang,
  selectedId,
  neighborIds = [],
  markers = [],
  route,
  pin,
  colorByConfidence = false,
  visibleConfidences = CONFIDENCES,
  onSelect,
  onPoint,
}: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [hovered, setHovered] = useState<{ id: number; x: number; y: number }>();
  const t = TEXT[lang];

  function toMapPoint(event: MouseEvent): DOMPoint | undefined {
    const matrix = svg.current?.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : undefined;
  }

  function handleClick(event: MouseEvent): void {
    const point = toMapPoint(event);
    if (point) onPoint?.(unproject(point.x, point.y));
    const id = Number((event.target as Element).getAttribute('data-province'));
    if (id) onSelect?.(id);
  }

  function handleMove(event: MouseEvent): void {
    const id = Number((event.target as Element).getAttribute('data-province'));
    const point = id ? toMapPoint(event) : undefined;
    setHovered(point ? { id, x: point.x, y: point.y } : undefined);
  }

  const hoveredProvince = hovered && getProvinceById(hovered.id);
  const line = route?.map(project);

  return (
    <svg
      ref={svg}
      className="iran-map"
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label={t.map}
      onClick={handleClick}
      onMouseMove={handleMove}
      onMouseLeave={() => setHovered(undefined)}
    >
      <g className="map-provinces">
        {provincePaths.map(({ id, d }) => (
          <path
            key={id}
            d={d}
            data-province={id}
            data-state={id === selectedId ? 'selected' : neighborIds.includes(id) ? 'neighbor' : undefined}
          />
        ))}
      </g>
      <g className="map-water">
        <text x="270" y="775">{t.gulf}</text>
        <text x="395" y="118">{t.caspian}</text>
        <text x="640" y="925">{t.oman}</text>
      </g>
      <Dots colored={colorByConfidence} visible={visibleConfidences} />
      {line ? (
        <line className="map-route" x1={line[0]?.[0]} y1={line[0]?.[1]} x2={line[1]?.[0]} y2={line[1]?.[1]} />
      ) : null}
      <g className="map-markers">
        {markers.map((city, index) => {
          if (!city.coordinates) return null;
          const [x, y] = project(city.coordinates);
          return (
            <g key={city.id} transform={`translate(${x} ${y})`}>
              <circle r={index < 2 ? 9 : 6} />
              {index < 2 ? <text y={-18}>{displayName(city, lang)}</text> : null}
            </g>
          );
        })}
      </g>
      {pin ? <circle className="map-pin" cx={project(pin)[0]} cy={project(pin)[1]} r="10" /> : null}
      {hovered && hoveredProvince ? (
        <text className="map-hover" x={hovered.x} y={hovered.y - 16}>
          {displayName(hoveredProvince, lang)}
        </text>
      ) : null}
    </svg>
  );
}
