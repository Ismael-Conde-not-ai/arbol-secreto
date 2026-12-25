// Posiciones (en % del lienzo del árbol) para los adornos, con el orden del prototipo.
const SLOTS = [
  { x: 48, y: 31 }, { x: 35, y: 50 }, { x: 64, y: 52 }, { x: 26, y: 71 }, { x: 58, y: 72 },
  { x: 42, y: 61 }, { x: 74, y: 73 }, { x: 54, y: 41 }, { x: 32, y: 41 }, { x: 44, y: 77 },
  { x: 68, y: 64 }, { x: 52, y: 24 }, { x: 22, y: 63 },
];

export const GOLDEN_SLOT = { x: 50, y: 44 };

const round1 = (n) => Math.round(n * 10) / 10;

/** Posición del adorno número `index`; pasados los slots fijos cae dentro del triángulo del árbol. */
export function pickSlot(index, rand = Math.random) {
  if (index < SLOTS.length) {
    const s = SLOTS[index];
    return { x: round1(s.x + (rand() * 4 - 2)), y: round1(s.y + (rand() * 4 - 2)) };
  }
  const y = 24 + rand() * 54; // 24..78
  const halfWidth = 6 + (y - 24) * 0.45;
  return { x: round1(50 + (rand() * 2 - 1) * halfWidth), y: round1(y) };
}
