import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { ddb } from '../src/lib/ddb.mjs';
import { hashToken } from '../src/lib/tokens.mjs';

const { handler: createTree } = await import('../src/handlers/createTree.mjs');
const { handler: getTree } = await import('../src/handlers/getTree.mjs');
const { handler: addOrnament } = await import('../src/handlers/addOrnament.mjs');
const { handler: updateTree } = await import('../src/handlers/updateTree.mjs');
const { handler: unlockHint } = await import('../src/handlers/unlockHint.mjs');
const { injectMeta, ogTags } = await import('../src/handlers/sharePage.mjs');

const TOKEN = 'token-de-prueba';
const TREE = 'valeria-aaaaaaaa';
const META = {
  PK: `TREE#${TREE}`,
  SK: 'META',
  ownerName: 'Valeria',
  ownerTokenHash: hashToken(TOKEN),
  welcomeMsg: 'hola',
  treeStyle: 'clasico',
  lightsColor: 'calidas',
  topper: 'estrella',
  hasGoldenSphere: false,
  ornamentCount: 2,
  createdAt: '2026-12-01T00:00:00.000Z',
};
const ORNAMENTS = [
  { PK: META.PK, SK: 'ORN#1700000000000-aaaaaa', emoji: '🎁', sender: 'Mateo', anonymous: false, hint: '', hintUnlocked: false, text: 'texto de Mateo', x: 1, y: 2 },
  { PK: META.PK, SK: 'ORN#1700000000001-bbbbbb', emoji: '🔔', sender: 'Anónimo', anonymous: true, hint: 'ama el café', hintUnlocked: true, text: 'texto anónimo', x: 3, y: 4 },
];

let sent;
let db; // respuestas por tipo de comando

beforeEach(() => {
  process.env.TABLE_NAME = 'tabla';
  process.env.UNLOCK_AT = '2999-12-25T00:00:00Z';
  process.env.MAX_ORNAMENTS = '100';
  sent = [];
  db = { GetCommand: { Item: structuredClone(META) }, QueryCommand: { Items: structuredClone(ORNAMENTS) } };
  mock.restoreAll();
  mock.method(ddb, 'send', async (command) => {
    const name = command.constructor.name;
    sent.push({ name, input: command.input });
    const reply = db[name];
    if (reply instanceof Error) throw reply;
    return reply ?? {};
  });
});

const event = (over = {}) => ({
  headers: {},
  pathParameters: { treeId: TREE },
  body: undefined,
  ...over,
});
const asOwner = { 'x-owner-token': TOKEN };
const body = (res) => JSON.parse(res.body);
const failure = (name, extra = {}) => Object.assign(new Error(name), { name, ...extra });

test('GET público: sin texto, remitente ni pista, y cacheable', async () => {
  const res = await getTree(event());
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['Cache-Control'], /s-maxage/);
  const data = body(res);
  assert.equal(data.isOwner, false);
  assert.equal(data.ornaments.length, 2);
  const raw = res.body;
  for (const secret of ['texto de Mateo', 'texto anónimo', 'Mateo', 'ama el café', 'ownerTokenHash']) {
    assert.equal(raw.includes(secret), false, `se filtró "${secret}"`);
  }
});

test('GET dueño antes de la fecha: sin texto, con pista desbloqueada, sin caché', async () => {
  const res = await getTree(event({ headers: asOwner }));
  const data = body(res);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(data.isOwner, true);
  assert.equal(data.unlocked, false);
  assert.ok(data.ornaments.every((o) => o.text === null));
  assert.equal(data.ornaments[0].sender, 'Mateo');
  assert.equal(data.ornaments[1].sender, null);
  assert.equal(data.ornaments[1].hint, 'ama el café');
  assert.equal(res.body.includes('ownerTokenHash'), false);
});

test('GET dueño después de la fecha: entrega los textos', async () => {
  process.env.UNLOCK_AT = '2020-12-25T00:00:00Z';
  const data = body(await getTree(event({ headers: asOwner })));
  assert.equal(data.unlocked, true);
  assert.deepEqual(data.ornaments.map((o) => o.text), ['texto de Mateo', 'texto anónimo']);
});

test('GET con token inválido responde 401 y con árbol inexistente 404', async () => {
  assert.equal((await getTree(event({ headers: { 'x-owner-token': 'malo' } }))).statusCode, 401);
  db.GetCommand = {};
  assert.equal((await getTree(event())).statusCode, 404);
  assert.equal((await getTree(event({ pathParameters: { treeId: 'Mala/Ruta' } }))).statusCode, 404);
});

test('POST /trees crea el árbol, devuelve el token y guarda solo su hash', async () => {
  const res = await createTree(event({ pathParameters: {}, body: JSON.stringify({ ownerName: 'Valería', treeStyle: 'pixel' }) }));
  assert.equal(res.statusCode, 201);
  const data = body(res);
  assert.match(data.treeId, /^valeria-[0-9a-f]{8}$/);
  assert.equal(data.tree.treeStyle, 'pixel');
  assert.equal(res.body.includes('ownerTokenHash'), false);
  const put = sent.find((s) => s.name === 'PutCommand').input.Item;
  assert.equal(put.ownerTokenHash, hashToken(data.ownerToken));
  assert.equal(JSON.stringify(put).includes(data.ownerToken), false);
});

test('POST /trees con árbol de referencia existente agrega la Esfera Dorada', async () => {
  const res = await createTree(event({ pathParameters: {}, body: JSON.stringify({ ownerName: 'Ana', referrer: TREE }) }));
  const data = body(res);
  assert.equal(data.tree.hasGoldenSphere, true);
  assert.equal(data.tree.ornamentCount, 1);
  assert.ok(sent.some((s) => s.name === 'TransactWriteCommand'));
});

test('POST /trees valida el cuerpo', async () => {
  const bad = (b) => createTree(event({ pathParameters: {}, body: b }));
  assert.equal((await bad('{}')).statusCode, 400);
  assert.equal((await bad('no json')).statusCode, 400);
  assert.equal((await bad(JSON.stringify({ ownerName: 'x'.repeat(21) }))).statusCode, 400);
  assert.equal((await bad(JSON.stringify({ ownerName: 'Ana', treeStyle: 'otro' }))).statusCode, 400);
  assert.equal((await bad(JSON.stringify({ ownerName: 'Ana', pad: 'x'.repeat(5000) }))).statusCode, 413);
});

test('POST /ornaments crea el adorno sin revelar su contenido', async () => {
  const res = await addOrnament(event({ body: JSON.stringify({ emoji: '🎁', text: 'Feliz Navidad', sender: 'Lucas' }) }));
  assert.equal(res.statusCode, 201);
  const data = body(res);
  assert.deepEqual(Object.keys(data.ornament).sort(), ['emoji', 'id', 'isGolden', 'x', 'y']);
  assert.equal(data.ornamentCount, 3);
  const items = sent.find((s) => s.name === 'TransactWriteCommand').input.TransactItems;
  assert.equal(items[1].Put.Item.text, 'Feliz Navidad');
});

test('POST /ornaments anónimo guarda "Anónimo" y la pista', async () => {
  await addOrnament(event({ body: JSON.stringify({ text: 'hola', anonymous: true, sender: 'Mi Nombre', hint: 'una pista' }) }));
  const item = sent.find((s) => s.name === 'TransactWriteCommand').input.TransactItems[1].Put.Item;
  assert.equal(item.sender, 'Anónimo');
  assert.equal(item.hint, 'una pista');
  assert.equal(item.hintUnlocked, false);
});

test('POST /ornaments rechaza emoji fuera de lista, texto vacío y árbol lleno', async () => {
  const post = (b) => addOrnament(event({ body: JSON.stringify(b) }));
  assert.equal((await post({ emoji: '💣', text: 'hola' })).statusCode, 400);
  assert.equal((await post({ text: '   ' })).statusCode, 400);
  assert.equal((await post({ text: 'x'.repeat(161) })).statusCode, 400);
  process.env.MAX_ORNAMENTS = '2';
  assert.equal((await post({ text: 'hola' })).statusCode, 409);
});

test('POST /ornaments traduce la carrera por el último lugar a 409', async () => {
  db.TransactWriteCommand = failure('TransactionCanceledException', { CancellationReasons: [{ Code: 'ConditionalCheckFailed' }, { Code: 'None' }] });
  const res = await addOrnament(event({ body: JSON.stringify({ text: 'hola' }) }));
  assert.equal(res.statusCode, 409);
  assert.equal(body(res).error, 'tree_full');
});

test('PATCH /trees exige token de dueño y solo cambia campos válidos', async () => {
  const patch = (headers, b) => updateTree(event({ headers, body: JSON.stringify(b) }));
  assert.equal((await patch({}, { ownerName: 'Nuevo' })).statusCode, 401);
  assert.equal((await patch({ 'x-owner-token': 'malo' }, { ownerName: 'Nuevo' })).statusCode, 401);
  assert.equal(sent.some((s) => s.name === 'UpdateCommand'), false);

  assert.equal((await patch(asOwner, { topper: 'cohete' })).statusCode, 400);
  const ok = await patch(asOwner, { ownerName: 'Nuevo', topper: 'angel' });
  assert.equal(ok.statusCode, 200);
  assert.equal(body(ok).tree.ownerName, 'Nuevo');
  const update = sent.find((s) => s.name === 'UpdateCommand').input;
  assert.equal(update.UpdateExpression, 'SET #f0 = :v0, #f1 = :v1');
  assert.equal('ownerTokenHash' in Object.fromEntries(Object.values(update.ExpressionAttributeNames).map((k) => [k, 1])), false);
});

test('unlock-hint exige dueño, valida el id y mapea ítem inexistente a 404', async () => {
  const call = (headers, ornamentId) => unlockHint(event({ headers, pathParameters: { treeId: TREE, ornamentId } }));
  assert.equal((await call({}, '1700000000001-bbbbbb')).statusCode, 401);
  assert.equal((await call(asOwner, '../META')).statusCode, 404);

  db.UpdateCommand = { Attributes: { hint: 'ama el café', hintUnlocked: true } };
  const ok = await call(asOwner, '1700000000001-bbbbbb');
  assert.equal(ok.statusCode, 200);
  assert.equal(body(ok).hint, 'ama el café');

  db.UpdateCommand = failure('ConditionalCheckFailedException');
  assert.equal((await call(asOwner, '1700000000002-cccccc')).statusCode, 404);
});

test('errores inesperados devuelven 500 sin detalles', async () => {
  mock.method(console, 'error', () => {});
  db.GetCommand = failure('ProvisionedThroughputExceededException');
  const res = await getTree(event());
  assert.equal(res.statusCode, 500);
  assert.deepEqual(body(res), { error: 'internal_error' });
});

test('sharePage: escapa el nombre en las etiquetas y reemplaza el bloque OG', () => {
  const tags = ogTags({ title: 'El árbol de "<b>Eva</b>" 🎄', description: 'd', url: 'https://x/t/a', image: 'https://x/og.png' });
  assert.equal(tags.includes('<b>'), false);
  assert.match(tags, /&lt;b&gt;/);
  const page = '<title>viejo</title><!--OG_TAGS--><meta property="og:title" content="viejo"><!--/OG_TAGS--><body>$&</body>';
  const out = injectMeta(page, { title: 'Nuevo $& título', tags });
  assert.ok(out.includes('<title>Nuevo $&amp; título</title>')); // el "$&" no se interpreta como patrón de reemplazo
  assert.equal(out.includes('viejo'), false);
  assert.ok(out.includes('<body>$&</body>'));
});
