import type { Context, MiddlewareHandler } from 'hono';
import type { ApiError } from '../../shared/api';

/** Fehler, der als JSON mit Status an den Client geht. */
export class HttpError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 500 | 502 | 503,
    message: string,
    readonly code = 'BAD_REQUEST',
  ) {
    super(message);
  }
}

export const MAX_JSON_BYTES = 64 * 1024;

/**
 * Liest einen JSON-Body mit harter Größengrenze. Der Body wird gestreamt gezählt,
 * damit auch Anfragen ohne Content-Length nicht mehr Speicher belegen als erlaubt.
 */
export async function readJson(request: Request, maxBytes = MAX_JSON_BYTES): Promise<Record<string, unknown>> {
  const mediaType = request.headers.get('Content-Type')?.split(';', 1)[0]?.trim().toLowerCase();
  if (mediaType !== 'application/json') throw new HttpError(415, 'Content-Type application/json erforderlich', 'UNSUPPORTED_MEDIA_TYPE');
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw new HttpError(413, 'Anfrage ist zu groß', 'TOO_LARGE');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'JSON-Anfrage fehlt');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch {
      throw new HttpError(400, 'Anfrage wurde unvollständig übertragen');
    }
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, 'Anfrage ist zu groß', 'TOO_LARGE');
    }
    chunks.push(chunk.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, 'Ungültige JSON-Anfrage');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'JSON-Objekt erforderlich');
  return body as Record<string, unknown>;
}

export function str(value: unknown, field: string, { min = 1, max = 200, trim = true } = {}): string {
  if (typeof value !== 'string') throw new HttpError(400, `${field} fehlt`);
  const text = trim ? value.trim() : value;
  if (text.length < min || text.length > max) throw new HttpError(400, `${field} muss ${min}–${max} Zeichen lang sein`);
  return text;
}

export function optionalStr(value: unknown, field: string, opts?: { min?: number; max?: number }): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return str(value, field, opts);
}

const ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export function id(value: unknown, field = 'id'): string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) throw new HttpError(400, `Gültige ${field} erforderlich`);
  return value;
}

export function errorBody(message: string, code: string): ApiError {
  return { error: message, code };
}

/** Sicherheits-Header für alle API-Antworten. */
export const apiHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'same-origin');
  if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
};

/**
 * Schutz gegen Cross-Site-Anfragen: Zustandsändernde Anfragen müssen vom eigenen
 * Ursprung kommen. Zusammen mit SameSite-Cookies und dem JSON-Zwang reicht das.
 */
export const sameOrigin: MiddlewareHandler = async (c, next) => {
  const method = c.req.method;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const origin = c.req.header('Origin');
    const own = new URL(c.req.url).origin;
    if (origin && origin !== own) throw new HttpError(403, 'Anfrage von fremder Seite abgelehnt', 'FORBIDDEN_ORIGIN');
    const site = c.req.header('Sec-Fetch-Site');
    if (site && site !== 'same-origin' && site !== 'none') throw new HttpError(403, 'Anfrage von fremder Seite abgelehnt', 'FORBIDDEN_ORIGIN');
  }
  await next();
};

export function isHttps(c: Context): boolean {
  return new URL(c.req.url).protocol === 'https:';
}
