const WORD_BITS = 31;
const TABLE_SIZE = 0x700;

export interface EditDistance {
  readonly length: number;
  measure(target: string): Int32Array;
}

function createBitParallel(query: string): EditDistance {
  const length = query.length;
  const lastBit = 1 << (length - 1);
  const masks = new Int32Array(TABLE_SIZE);
  for (let i = 0; i < length; i++) {
    const code = query.charCodeAt(i);
    if (code < TABLE_SIZE) masks[code] = (masks[code] as number) | (1 << i);
  }
  let distances = new Int32Array(64);

  return {
    length,
    measure(target) {
      if (target.length >= distances.length) distances = new Int32Array(target.length * 2);
      let positive = -1;
      let negative = 0;
      let distance = length;
      distances[0] = distance;
      for (let j = 0; j < target.length; j++) {
        const match = masks[target.charCodeAt(j)] ?? 0;
        const vertical = match | negative;
        const horizontal = (((match & positive) + positive) ^ positive) | match;
        let up = negative | ~(horizontal | positive);
        let down = positive & horizontal;
        if (up & lastBit) distance++;
        else if (down & lastBit) distance--;
        up = (up << 1) | 1;
        down <<= 1;
        positive = down | ~(vertical | up);
        negative = up & vertical;
        distances[j + 1] = distance;
      }
      return distances;
    },
  };
}

function createTable(query: string): EditDistance {
  const length = query.length;
  const column = new Int32Array(length + 1);
  let distances = new Int32Array(64);

  return {
    length,
    measure(target) {
      if (target.length >= distances.length) distances = new Int32Array(target.length * 2);
      for (let i = 0; i <= length; i++) column[i] = i;
      distances[0] = length;
      for (let j = 1; j <= target.length; j++) {
        const code = target.charCodeAt(j - 1);
        let diagonal = column[0] as number;
        column[0] = j;
        for (let i = 1; i <= length; i++) {
          const above = column[i] as number;
          const cost = query.charCodeAt(i - 1) === code ? 0 : 1;
          column[i] = Math.min(above + 1, (column[i - 1] as number) + 1, diagonal + cost);
          diagonal = above;
        }
        distances[j] = column[length] as number;
      }
      return distances;
    },
  };
}

export function createEditDistance(query: string): EditDistance {
  return query.length > 0 && query.length <= WORD_BITS ? createBitParallel(query) : createTable(query);
}
