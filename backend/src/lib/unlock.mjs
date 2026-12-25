/**
 * El servidor decide si los mensajes ya se pueden abrir. Si UNLOCK_AT no es una
 * fecha válida, Date.parse devuelve NaN, la comparación es falsa y todo queda bloqueado.
 */
export const unlockAt = () => process.env.UNLOCK_AT || '2026-12-25T04:00:00Z';

export const isUnlocked = (now = Date.now()) => now >= Date.parse(unlockAt());
