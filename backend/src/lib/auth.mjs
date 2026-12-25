import { TREE_ID_RE } from './constants.mjs';
import { HttpError, header } from './http.mjs';
import { getMeta } from './repo.mjs';
import { tokenMatches } from './tokens.mjs';

/** Lee el treeId de la ruta y responde 404 si no tiene forma válida. */
export function treeIdParam(event) {
  const id = event.pathParameters?.treeId;
  if (typeof id !== 'string' || id.length > 40 || !TREE_ID_RE.test(id)) {
    throw new HttpError(404, 'tree_not_found');
  }
  return id;
}

export async function loadTree(event) {
  const treeId = treeIdParam(event);
  const meta = await getMeta(treeId);
  if (!meta) throw new HttpError(404, 'tree_not_found');
  return { treeId, meta };
}

/** Token presente en el header (puede ser inválido). */
export const ownerTokenOf = (event) => header(event, 'x-owner-token');

export const hasValidOwnerToken = (event, meta) => tokenMatches(ownerTokenOf(event), meta.ownerTokenHash);

export function requireOwner(event, meta) {
  if (!hasValidOwnerToken(event, meta)) throw new HttpError(401, 'invalid_owner_token');
}
