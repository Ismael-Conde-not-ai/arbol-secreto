// Forma pública de cada entidad. Este módulo es la única frontera entre lo que se
// guarda en DynamoDB y lo que sale por la API.

export const treeIdOf = (meta) => meta.PK.slice('TREE#'.length);

export const treeView = (meta) => ({
  id: treeIdOf(meta),
  ownerName: meta.ownerName,
  welcomeMsg: meta.welcomeMsg,
  treeStyle: meta.treeStyle,
  lightsColor: meta.lightsColor,
  topper: meta.topper,
  hasGoldenSphere: !!meta.hasGoldenSphere,
  ornamentCount: meta.ornamentCount ?? 0,
  createdAt: meta.createdAt,
});

/** Lo que ve cualquier visitante: solo el adorno y su lugar. Nunca texto, remitente ni pista. */
export const publicOrnament = (o) => ({
  id: o.SK.slice('ORN#'.length),
  emoji: o.emoji,
  x: o.x,
  y: o.y,
  isGolden: !!o.isGolden,
});

/**
 * Lo que ve el dueño. El remitente de un mensaje anónimo nunca sale. Antes de la
 * fecha de apertura no hay texto y la pista solo aparece si el dueño la desbloqueó;
 * desde la apertura se entregan el texto y todas las pistas.
 */
export const ownerOrnament = (o, unlocked) => {
  const hintUnlocked = !!o.anonymous && (!!o.hintUnlocked || unlocked);
  return {
    ...publicOrnament(o),
    anonymous: !!o.anonymous,
    sender: o.anonymous ? null : o.sender,
    hintUnlocked,
    hint: hintUnlocked ? o.hint : null,
    text: unlocked ? o.text : null,
  };
};
