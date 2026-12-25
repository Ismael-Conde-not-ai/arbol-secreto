import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORNAMENT_ID_RE, TREE_ID_RE } from '../src/lib/constants.mjs';
import { newOrnamentId, newTreeId, slugify } from '../src/lib/ids.mjs';
import { pickSlot } from '../src/lib/slots.mjs';
import { hashToken, newToken, tokenMatches } from '../src/lib/tokens.mjs';
import { isUnlocked } from '../src/lib/unlock.mjs';
import { bool, oneOf, text } from '../src/lib/validate.mjs';
import { ownerOrnament, publicOrnament } from '../src/lib/view.mjs';

test('text: recorta, colapsa espacios y cuenta emojis como un carácter', () => {
  assert.equal(text('  hola   mundo ', { field: 'f', max: 20 }), 'hola mundo');
  assert.equal(text('🎄'.repeat(5), { field: 'f', max: 5 }), '🎄🎄🎄🎄🎄');
  assert.throws(() => text('🎄'.repeat(6), { field: 'f', max: 5 }), { code: 'f_too_long' });
});

test('text: exige valor cuando min > 0 y usa fallback cuando existe', () => {
  assert.throws(() => text('   ', { field: 'name', min: 1, max: 5 }), { code: 'name_required' });
  assert.throws(() => text(undefined, { field: 'name', min: 1, max: 5 }), { code: 'name_required' });
  assert.equal(text('', { field: 'f', max: 5, fallback: 'x' }), 'x');
  assert.throws(() => text(42, { field: 'f', max: 5 }), { code: 'f_invalid' });
});

test('text: elimina caracteres de control y respeta saltos de línea solo si multiline', () => {
  assert.equal(text('a\u0000b\u0007c', { field: 'f', max: 10 }), 'a b c');
  assert.equal(text('a\nb', { field: 'f', max: 10 }), 'a b');
  assert.equal(text('a\nb', { field: 'f', max: 10, multiline: true }), 'a\nb');
});

test('oneOf y bool validan los tipos', () => {
  assert.equal(oneOf('pixel', ['pixel'], { field: 'f' }), 'pixel');
  assert.throws(() => oneOf('otro', ['pixel'], { field: 'f' }), { code: 'f_invalid' });
  assert.equal(oneOf(undefined, ['pixel'], { field: 'f', fallback: 'pixel' }), 'pixel');
  assert.equal(bool(true, { field: 'f' }), true);
  assert.equal(bool(undefined, { field: 'f' }), false);
  assert.throws(() => bool('true', { field: 'f' }), { code: 'f_invalid' });
});

test('tokens: coinciden solo con el token original', () => {
  const token = newToken();
  const hash = hashToken(token);
  assert.equal(tokenMatches(token, hash), true);
  assert.equal(tokenMatches(newToken(), hash), false);
  assert.equal(tokenMatches(undefined, hash), false);
  assert.equal(tokenMatches('', hash), false);
  assert.equal(tokenMatches('x'.repeat(500), hash), false);
  assert.equal(tokenMatches(token, undefined), false);
  assert.notEqual(token, hash);
});

test('ids: slug sin acentos y con formato válido', () => {
  assert.equal(slugify('Valería Núñez'), 'valeria-nunez');
  assert.equal(slugify('¡¡¡'), 'arbol');
  assert.equal(slugify('A'.repeat(40)).length, 20);
  assert.match(newTreeId('Tía Carmen'), TREE_ID_RE);
  assert.match(newTreeId('Tía Carmen'), /^tia-carmen-[0-9a-f]{8}$/);
  assert.match(newOrnamentId(), ORNAMENT_ID_RE);
});

test('ids: los ornamentId se ordenan por fecha', () => {
  const a = newOrnamentId(1_700_000_000_000);
  const b = newOrnamentId(1_700_000_000_001);
  assert.ok(a < b);
});

test('slots: siempre dentro del lienzo, incluso pasados los slots fijos', () => {
  for (let i = 0; i < 300; i++) {
    const { x, y } = pickSlot(i);
    assert.ok(x >= 5 && x <= 95, `x=${x} fuera de rango en ${i}`);
    assert.ok(y >= 15 && y <= 85, `y=${y} fuera de rango en ${i}`);
  }
});

test('unlock: bloqueado antes de UNLOCK_AT y abierto desde esa fecha', () => {
  process.env.UNLOCK_AT = '2026-12-25T00:00:00Z';
  assert.equal(isUnlocked(Date.parse('2026-12-24T23:59:59Z')), false);
  assert.equal(isUnlocked(Date.parse('2026-12-25T00:00:00Z')), true);
  process.env.UNLOCK_AT = 'no-es-fecha';
  assert.equal(isUnlocked(Date.parse('2030-01-01T00:00:00Z')), false);
});

const stored = (over = {}) => ({
  PK: 'TREE#valeria-aaaaaaaa',
  SK: 'ORN#1700000000000-abcdef',
  emoji: '🎁',
  sender: 'Mateo',
  anonymous: false,
  hint: 'ama el café',
  hintUnlocked: false,
  text: 'mensaje secreto',
  x: 10,
  y: 20,
  ...over,
});

test('vista pública: nunca expone texto, remitente ni pista', () => {
  const view = publicOrnament(stored({ anonymous: true, hintUnlocked: true }));
  assert.deepEqual(Object.keys(view).sort(), ['emoji', 'id', 'isGolden', 'x', 'y']);
  assert.equal(JSON.stringify(view).includes('secreto'), false);
});

test('vista del dueño: texto solo tras la fecha, pista solo si se desbloqueó, anónimo sin remitente', () => {
  const locked = ownerOrnament(stored(), false);
  assert.equal(locked.text, null);
  assert.equal(locked.sender, 'Mateo');

  assert.equal(ownerOrnament(stored(), true).text, 'mensaje secreto');

  const anonLocked = ownerOrnament(stored({ anonymous: true, sender: 'Anónimo' }), false);
  assert.equal(anonLocked.sender, null);
  assert.equal(anonLocked.hint, null);

  const anonHint = ownerOrnament(stored({ anonymous: true, hintUnlocked: true }), false);
  assert.equal(anonHint.hint, 'ama el café');
  assert.equal(anonHint.text, null);
});

test('vista del dueño tras la apertura: todas las pistas visibles, remitente anónimo oculto', () => {
  const anon = ownerOrnament(stored({ anonymous: true, sender: 'Anónimo', hintUnlocked: false }), true);
  assert.equal(anon.hint, 'ama el café');
  assert.equal(anon.hintUnlocked, true);
  assert.equal(anon.sender, null);
  assert.equal(anon.text, 'mensaje secreto');

  const named = ownerOrnament(stored(), true);
  assert.equal(named.hint, null); // los mensajes con nombre no tienen pista
  assert.equal(named.hintUnlocked, false);
});
