import { cpSync, mkdirSync } from 'node:fs';

const source = new URL('../../dist/data/', import.meta.url);
const target = new URL('../public/data/', import.meta.url);

mkdirSync(target, { recursive: true });
cpSync(source, target, { recursive: true });
