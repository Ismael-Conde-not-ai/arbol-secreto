import { loadTree } from '../lib/auth.mjs';
import { DEFAULT_HINT, DEFAULT_SENDER, EMOJIS } from '../lib/constants.mjs';
import { HttpError, json, readJson, wrap } from '../lib/http.mjs';
import { newOrnamentId } from '../lib/ids.mjs';
import { addOrnament, isConditionFailure } from '../lib/repo.mjs';
import { pickSlot } from '../lib/slots.mjs';
import { bool, oneOf, text } from '../lib/validate.mjs';
import { publicOrnament } from '../lib/view.mjs';

const maxOrnaments = () => Number(process.env.MAX_ORNAMENTS || 100);

export const handler = wrap(async (event) => {
  const { treeId, meta } = await loadTree(event);

  const body = readJson(event);
  const emoji = oneOf(body.emoji, EMOJIS, { field: 'emoji', fallback: EMOJIS[0] });
  const message = text(body.text, { field: 'text', min: 1, max: 160, multiline: true });
  const anonymous = bool(body.anonymous, { field: 'anonymous' });
  const sender = anonymous
    ? 'Anónimo'
    : text(body.sender, { field: 'sender', max: 20, fallback: DEFAULT_SENDER });
  const hint = anonymous ? text(body.hint, { field: 'hint', max: 45, fallback: DEFAULT_HINT }) : '';

  const max = maxOrnaments();
  const count = meta.ornamentCount ?? 0;
  if (count >= max) throw new HttpError(409, 'tree_full');

  const id = newOrnamentId();
  const { x, y } = pickSlot(count);
  const item = {
    PK: meta.PK,
    SK: `ORN#${id}`,
    entity: 'ORNAMENT',
    emoji,
    sender,
    anonymous,
    hint,
    hintUnlocked: false,
    text: message,
    x,
    y,
    isGolden: false,
    createdAt: new Date().toISOString(),
  };

  try {
    await addOrnament(treeId, item, max);
  } catch (err) {
    // La condición también falla si otro adorno llenó el árbol entre la lectura y la escritura.
    if (isConditionFailure(err)) throw new HttpError(409, 'tree_full');
    if (err?.name === 'TransactionCanceledException') throw new HttpError(409, 'conflict_retry');
    throw err;
  }

  return json(201, { ornament: publicOrnament(item), ornamentCount: count + 1 });
});
