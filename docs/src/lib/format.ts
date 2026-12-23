export type Lang = 'en' | 'fa';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

const formatters = {
  en: new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }),
  fa: new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }),
};

export function formatNumber(value: number, lang: Lang): string {
  return formatters[lang].format(value);
}

export function localizeDigits(text: string, lang: Lang): string {
  return lang === 'fa' ? text.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit) : text;
}

export function displayName(place: { fa: string; nameEn: string }, lang: Lang): string {
  return lang === 'fa' ? place.fa : place.nameEn;
}

export function joinNames(names: string[], lang: Lang): string {
  return names.join(lang === 'fa' ? '، ' : ', ');
}
