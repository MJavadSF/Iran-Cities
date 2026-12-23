const REPLACEMENTS: Readonly<Record<string, string>> = {
  'ي': 'ی',
  'ى': 'ی',
  'ئ': 'ی',
  'ك': 'ک',
  'ة': 'ه',
  'ۀ': 'ه',
  'ؤ': 'و',
  'أ': 'ا',
  'إ': 'ا',
  'آ': 'ا',
  'ٱ': 'ا',
};

const FOLDABLE = /[\s\-_'\u2019`]+|\u200c|\u200d|\u0640|[\u064b-\u065f]|\u0670|[يىئكةۀؤأإآٱ\u0660-\u0669\u06f0-\u06f9]/g;

const ARABIC_ZERO = 0x0660;
const PERSIAN_ZERO = 0x06f0;

function fold(match: string): string {
  const replacement = REPLACEMENTS[match];
  if (replacement !== undefined) return replacement;
  const code = match.charCodeAt(0);
  if (code >= PERSIAN_ZERO && code <= PERSIAN_ZERO + 9) return String(code - PERSIAN_ZERO);
  if (code >= ARABIC_ZERO && code <= ARABIC_ZERO + 9) return String(code - ARABIC_ZERO);
  return '';
}

export function normalize(input: string): string {
  return input.toLowerCase().replace(FOLDABLE, fold);
}
