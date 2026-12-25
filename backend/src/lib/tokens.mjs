import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Token de dueño: 192 bits de entropía, seguro para URL. */
export const newToken = () => randomBytes(24).toString('base64url');

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

/** Compara en tiempo constante el hash del token recibido con el hash guardado. */
export function tokenMatches(token, storedHash) {
  if (typeof token !== 'string' || token.length === 0 || token.length > 128) return false;
  if (typeof storedHash !== 'string') return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
