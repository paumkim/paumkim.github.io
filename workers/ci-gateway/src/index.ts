/**
 * ci-gateway: the Cloudflare-side trust anchor for this repo's automation.
 *
 * GitHub Actions proves who it is with a short-lived OIDC token (no stored
 * secret); this Worker verifies the signature and the claims before doing
 * anything on the caller's behalf. The model key, when stage 2 adds it, lives
 * here in Cloudflare and never travels to GitHub.
 *
 * Endpoints:
 *   GET  /health   liveness probe
 *   POST /session  verify a GitHub OIDC bearer token, echo the verified identity
 */

import { checkClaims, type ExpectedClaims, type OidcClaims } from './claims.ts';
import { verifyJwt, type JsonWebKeySet } from './jwt.ts';

interface Env {
  /** Repository allowed to call the gateway, e.g. "owner/name". */
  REPOSITORY: string;
  /** OIDC audience the workflow requests. */
  AUDIENCE: string;
  /** Optional GitHub environment the job must run in. */
  ENVIRONMENT?: string;
  /** Override only for tests or a proxy. */
  GITHUB_OIDC_JWKS_URL?: string;
}

const DEFAULT_JWKS_URL = 'https://token.actions.githubusercontent.com/.well-known/jwks';
const JWKS_TTL_MS = 60 * 60 * 1000;
const ALLOWED_REF = 'refs/heads/main';

let jwksCache: { keys: JsonWebKeySet['keys']; fetchedAt: number } | null = null;

async function loadJwks(url: string): Promise<JsonWebKeySet> {
  const now = Date.now();
  if (jwksCache && now - jwksCache.fetchedAt < JWKS_TTL_MS) {
    return { keys: jwksCache.keys };
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`JWKS fetch failed: ${response.status}`);
  }
  const jwks = (await response.json()) as JsonWebKeySet;
  jwksCache = { keys: jwks.keys, fetchedAt: now };
  return jwks;
}

function json(body: unknown, status = 200): Response {
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') ?? '';
  const match = /^bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      if (request.method !== 'GET') {
        return json({ ok: false, error: 'method not allowed' }, 405);
      }
      return json({ ok: true, name: 'ci-gateway' });
    }
    if (url.pathname !== '/session') {
      return json({ ok: false, error: 'not found' }, 404);
    }
    if (request.method !== 'POST') {
      return json({ ok: false, error: 'method not allowed' }, 405);
    }

    const token = bearerToken(request);
    if (!token) {
      return json({ ok: false, error: 'missing bearer token' }, 401);
    }

    let claims: OidcClaims;
    try {
      claims = await verifyJwt(token, await loadJwks(env.GITHUB_OIDC_JWKS_URL ?? DEFAULT_JWKS_URL));
    } catch (error) {
      return json({ ok: false, error: error instanceof Error ? error.message : 'invalid token' }, 401);
    }

    const expected: ExpectedClaims = {
      repository: env.REPOSITORY,
      audience: env.AUDIENCE,
      ref: ALLOWED_REF,
      ...(env.ENVIRONMENT === undefined ? {} : { environment: env.ENVIRONMENT }),
    };
    const errors = checkClaims(claims, expected);
    if (errors.length > 0) {
      return json({ ok: false, errors }, 403);
    }

    return json({
      ok: true,
      sub: claims.sub ?? null,
      repository: claims.repository ?? null,
      ref: claims.ref ?? null,
      environment: claims.environment ?? null,
      run_id: claims.run_id ?? null,
      expires_at: claims.exp ?? null,
    });
  },
};
