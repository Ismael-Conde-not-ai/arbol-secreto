import { randomBytes } from 'node:crypto';

/** "Valería Núñez" -> "valeria-nunez" (máx. 20 caracteres, "arbol" si queda vacío). */
export function slugify(name) {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20)
    .replace(/-+$/g, '');
  return slug || 'arbol';
}

export const newTreeId = (ownerName) => `${slugify(ownerName)}-${randomBytes(4).toString('hex')}`;

/** Id ordenable por fecha: 13 dígitos de epoch en ms + 6 hex aleatorios. */
export const newOrnamentId = (now = Date.now()) =>
  `${String(now).padStart(13, '0')}-${randomBytes(3).toString('hex')}`;
