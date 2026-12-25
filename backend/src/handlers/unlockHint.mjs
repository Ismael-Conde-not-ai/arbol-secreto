import { loadTree, requireOwner } from '../lib/auth.mjs';
import { ORNAMENT_ID_RE } from '../lib/constants.mjs';
import { HttpError, json, wrap } from '../lib/http.mjs';
import { isConditionFailure, unlockHint } from '../lib/repo.mjs';

export const handler = wrap(async (event) => {
  const { treeId, meta } = await loadTree(event);
  requireOwner(event, meta);

  const ornamentId = event.pathParameters?.ornamentId;
  if (typeof ornamentId !== 'string' || !ORNAMENT_ID_RE.test(ornamentId)) {
    throw new HttpError(404, 'ornament_not_found');
  }

  let updated;
  try {
    updated = await unlockHint(treeId, ornamentId);
  } catch (err) {
    if (isConditionFailure(err)) throw new HttpError(404, 'ornament_not_found');
    throw err;
  }
  return json(200, { id: ornamentId, hintUnlocked: true, hint: updated.hint });
});
