import { hasValidOwnerToken, loadTree, ownerTokenOf } from '../lib/auth.mjs';
import { HttpError, json, wrap } from '../lib/http.mjs';
import { listOrnaments } from '../lib/repo.mjs';
import { isUnlocked, unlockAt } from '../lib/unlock.mjs';
import { ownerOrnament, publicOrnament, treeView } from '../lib/view.mjs';

// Respuesta pública cacheable en CloudFront unos segundos; la del dueño nunca se cachea.
const PUBLIC_CACHE = 'public, max-age=0, s-maxage=15';

export const handler = wrap(async (event) => {
  const { treeId, meta } = await loadTree(event);

  const token = ownerTokenOf(event);
  const owner = token !== undefined && hasValidOwnerToken(event, meta);
  if (token !== undefined && !owner) throw new HttpError(401, 'invalid_owner_token');

  const unlocked = isUnlocked();
  const ornaments = await listOrnaments(treeId);

  return json(
    200,
    {
      tree: treeView(meta),
      ornaments: ornaments.map((o) => (owner ? ownerOrnament(o, unlocked) : publicOrnament(o))),
      isOwner: owner,
      unlocked,
      unlockAt: unlockAt(),
    },
    owner ? 'no-store' : PUBLIC_CACHE,
  );
});
