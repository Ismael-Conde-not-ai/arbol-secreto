import {
  DEFAULT_WELCOME,
  GOLDEN_EMOJI,
  GOLDEN_TEXT,
  LIGHTS,
  TOPPERS,
  TREE_ID_RE,
  TREE_STYLES,
} from '../lib/constants.mjs';
import { HttpError, json, readJson, wrap } from '../lib/http.mjs';
import { newOrnamentId, newTreeId } from '../lib/ids.mjs';
import { createTree, getMeta, isConditionFailure } from '../lib/repo.mjs';
import { GOLDEN_SLOT } from '../lib/slots.mjs';
import { hashToken, newToken } from '../lib/tokens.mjs';
import { oneOf, text } from '../lib/validate.mjs';
import { treeView } from '../lib/view.mjs';

const MAX_ID_ATTEMPTS = 3;

/** Un árbol de referencia válido y existente da derecho a la Esfera Dorada. */
async function referrerExists(referrer) {
  if (typeof referrer !== 'string' || referrer.length > 40 || !TREE_ID_RE.test(referrer)) return false;
  return (await getMeta(referrer)) !== null;
}

export const handler = wrap(async (event) => {
  const body = readJson(event);
  const ownerName = text(body.ownerName, { field: 'ownerName', min: 1, max: 20 });
  const welcomeMsg = text(body.welcomeMsg, { field: 'welcomeMsg', max: 90, fallback: DEFAULT_WELCOME });
  const treeStyle = oneOf(body.treeStyle, TREE_STYLES, { field: 'treeStyle', fallback: 'clasico' });
  const lightsColor = oneOf(body.lightsColor, LIGHTS, { field: 'lightsColor', fallback: 'calidas' });
  const topper = oneOf(body.topper, TOPPERS, { field: 'topper', fallback: 'estrella' });
  const golden = await referrerExists(body.referrer);

  const ownerToken = newToken();
  const now = new Date().toISOString();

  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    const treeId = newTreeId(ownerName);
    const meta = {
      PK: `TREE#${treeId}`,
      SK: 'META',
      entity: 'TREE',
      ownerName,
      ownerTokenHash: hashToken(ownerToken),
      welcomeMsg,
      treeStyle,
      lightsColor,
      topper,
      hasGoldenSphere: golden,
      ornamentCount: golden ? 1 : 0,
      createdAt: now,
    };
    const goldenOrnament = golden
      ? {
          PK: meta.PK,
          SK: `ORN#${newOrnamentId()}`,
          entity: 'ORNAMENT',
          emoji: GOLDEN_EMOJI,
          sender: 'Árbol Secreto',
          anonymous: false,
          hint: '',
          hintUnlocked: true,
          text: GOLDEN_TEXT,
          x: GOLDEN_SLOT.x,
          y: GOLDEN_SLOT.y,
          isGolden: true,
          createdAt: now,
        }
      : null;

    try {
      await createTree(meta, goldenOrnament);
    } catch (err) {
      if (isConditionFailure(err)) continue; // colisión de id: reintentar con otro sufijo
      throw err;
    }
    return json(201, { treeId, ownerToken, tree: treeView(meta) });
  }
  throw new HttpError(503, 'try_again');
});
