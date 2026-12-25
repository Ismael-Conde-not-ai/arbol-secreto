import { HttpError } from './http.mjs';

// Caracteres de control (se conserva \n, que se trata aparte).
const CONTROL = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u2028\u2029]/g;

const bad = (code) => new HttpError(400, code);

/**
 * Normaliza y valida un texto. La longitud se mide en caracteres Unicode (no en
 * unidades UTF-16), de modo que un emoji cuenta como uno.
 */
export function text(value, { field, max, min = 0, multiline = false, fallback }) {
  let s = '';
  if (value !== undefined && value !== null) {
    if (typeof value !== 'string') throw bad(`${field}_invalid`);
    s = value.normalize('NFC').replace(CONTROL, ' ');
    s = multiline ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
    s = s.trim();
  }
  if (s === '') {
    if (fallback !== undefined) return fallback;
    if (min > 0) throw bad(`${field}_required`);
    return '';
  }
  const length = [...s].length;
  if (length < min) throw bad(`${field}_required`);
  if (length > max) throw bad(`${field}_too_long`);
  return s;
}

export function oneOf(value, allowed, { field, fallback }) {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    throw bad(`${field}_required`);
  }
  if (!allowed.includes(value)) throw bad(`${field}_invalid`);
  return value;
}

export function bool(value, { field, fallback = false }) {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'boolean') throw bad(`${field}_invalid`);
  return value;
}
