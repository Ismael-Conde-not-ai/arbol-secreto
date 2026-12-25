import { requireOwner, loadTree } from '../lib/auth.mjs';
import { LIGHTS, TOPPERS, TREE_STYLES } from '../lib/constants.mjs';
import { json, readJson, wrap } from '../lib/http.mjs';
import { updateMeta } from '../lib/repo.mjs';
import { oneOf, text } from '../lib/validate.mjs';
import { treeView } from '../lib/view.mjs';

/** Cambios parciales: solo se actualizan los campos presentes en el cuerpo. */
export const handler = wrap(async (event) => {
  const { treeId, meta } = await loadTree(event);
  requireOwner(event, meta);

  const body = readJson(event);
  const changes = {};
  if (body.ownerName !== undefined) {
    changes.ownerName = text(body.ownerName, { field: 'ownerName', min: 1, max: 20 });
  }
  if (body.welcomeMsg !== undefined) {
    changes.welcomeMsg = text(body.welcomeMsg, { field: 'welcomeMsg', min: 1, max: 90 });
  }
  if (body.treeStyle !== undefined) changes.treeStyle = oneOf(body.treeStyle, TREE_STYLES, { field: 'treeStyle' });
  if (body.lightsColor !== undefined) changes.lightsColor = oneOf(body.lightsColor, LIGHTS, { field: 'lightsColor' });
  if (body.topper !== undefined) changes.topper = oneOf(body.topper, TOPPERS, { field: 'topper' });

  if (Object.keys(changes).length > 0) await updateMeta(treeId, changes);
  return json(200, { tree: treeView({ ...meta, ...changes }) });
});
