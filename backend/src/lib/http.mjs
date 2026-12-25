export class HttpError extends Error {
  constructor(status, code, message) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

const BASE_HEADERS = { 'X-Content-Type-Options': 'nosniff' };

export function json(status, body, cache = 'no-store') {
  return {
    statusCode: status,
    headers: { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache },
    body: JSON.stringify(body),
  };
}

export function html(status, body, cache = 'no-store') {
  return {
    statusCode: status,
    headers: { ...BASE_HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache },
    body,
  };
}

/** Lee y valida un cuerpo JSON de tipo objeto con un tope de tamaño. */
export function readJson(event, maxBytes = 4096) {
  let raw = event.body ?? '';
  if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8');
  if (Buffer.byteLength(raw) > maxBytes) throw new HttpError(413, 'body_too_large');
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'invalid_json');
  }
  return value;
}

/** API Gateway HTTP API (payload v2) entrega los nombres de header en minúsculas. */
export function header(event, name) {
  return event.headers?.[name.toLowerCase()];
}

/** Envuelve un handler: mapea HttpError a su código y oculta errores internos. */
export const wrap = (fn) => async (event) => {
  try {
    return await fn(event);
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.code });
    console.error(JSON.stringify({ level: 'error', message: err.message, name: err.name, stack: err.stack }));
    return json(500, { error: 'internal_error' });
  }
};
