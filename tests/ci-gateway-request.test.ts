import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import gateway from '../workers/ci-gateway/src/index.ts';
import { OIDC_ISSUER, type OidcClaims } from '../workers/ci-gateway/src/claims.ts';

const NOW = Math.floor(Date.now() / 1000);
const REPOSITORY = 'paumkim/paumkim.github.io';
const AUDIENCE = 'ci-gateway';
const JWKS_URL = 'https://oidc.example.test/jwks';

// One key pair for the whole file: the gateway caches the key set after the
// first successful fetch, so every token below is signed by this key.
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwks = {
  keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' }],
};

const env = {
  REPOSITORY,
  AUDIENCE,
  ENVIRONMENT: 'production',
  GITHUB_OIDC_JWKS_URL: JWKS_URL,
};

const validClaims: OidcClaims = {
  iss: OIDC_ISSUER,
  aud: AUDIENCE,
  exp: NOW + 300,
  nbf: NOW - 30,
  repository: REPOSITORY,
  ref: 'refs/heads/main',
  environment: 'production',
  sub: `repo:${REPOSITORY}:environment:production`,
  run_id: '42',
};

function signedToken(claims: OidcClaims): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-key', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), privateKey).toString('base64url');
  return `${header}.${payload}.${signature}`;
}

function sessionRequest(token?: string): Request {
  const headers: Record<string, string> = token === undefined ? {} : { authorization: `Bearer ${token}` };
  return new Request('https://gateway.test/session', { method: 'POST', headers });
}

function stubFetch(handler: (url: string) => Response): void {
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.resolve(handler(url));
  }) as typeof fetch;
}

function stubJwks(): void {
  stubFetch(() => new Response(JSON.stringify(jwks), { status: 200, headers: { 'content-type': 'application/json' } }));
}

test('GET /health answers ok without a token', async () => {
  const response = await gateway.fetch(new Request('https://gateway.test/health'), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, name: 'ci-gateway' });
});

test('POST /health is a 405', async () => {
  const response = await gateway.fetch(
    new Request('https://gateway.test/health', { method: 'POST' }),
    env,
  );
  assert.equal(response.status, 405);
  assert.deepEqual(await response.json(), { ok: false, error: 'method not allowed' });
});

test('an unknown path is a 404', async () => {
  const response = await gateway.fetch(new Request('https://gateway.test/nope'), env);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { ok: false, error: 'not found' });
});

test('GET /session is a 405', async () => {
  const response = await gateway.fetch(new Request('https://gateway.test/session'), env);
  assert.equal(response.status, 405);
  assert.deepEqual(await response.json(), { ok: false, error: 'method not allowed' });
});

test('a bearer token is required', async () => {
  const response = await gateway.fetch(
    new Request('https://gateway.test/session', { method: 'POST', headers: { authorization: 'Basic abc' } }),
    env,
  );
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { ok: false, error: 'missing bearer token' });
});

test('a JWKS fetch failure rejects the token', async () => {
  // Must run before the first successful JWKS fetch below: the gateway caches the key set.
  let requested = '';
  stubFetch((url) => {
    requested = url;
    return new Response('unavailable', { status: 503 });
  });
  const response = await gateway.fetch(sessionRequest(signedToken(validClaims)), env);
  assert.equal(response.status, 401);
  assert.match(((await response.json()) as { error: string }).error, /JWKS fetch failed: 503/);
  assert.equal(requested, JWKS_URL);
});

test('a valid token is echoed back as the verified identity', async () => {
  stubJwks();
  const response = await gateway.fetch(sessionRequest(signedToken(validClaims)), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    sub: validClaims.sub,
    repository: REPOSITORY,
    ref: 'refs/heads/main',
    environment: 'production',
    run_id: '42',
    expires_at: NOW + 300,
  });
});

test('a valid token for another repository is refused', async () => {
  const response = await gateway.fetch(
    sessionRequest(signedToken({ ...validClaims, repository: 'attacker/fork' })),
    env,
  );
  assert.equal(response.status, 403);
  const body = (await response.json()) as { ok: boolean; errors: string[] };
  assert.equal(body.ok, false);
  assert.ok(body.errors.some((error) => error.startsWith('repository:')));
});

test('an unsigned token is refused', async () => {
  const header = Buffer.from(JSON.stringify({ alg: 'none', kid: 'test-key' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(validClaims)).toString('base64url');
  const response = await gateway.fetch(sessionRequest(`${header}.${payload}.`), env);
  assert.equal(response.status, 401);
  assert.match(((await response.json()) as { error: string }).error, /unsupported algorithm: none/);
});

test('the environment is only required when the gateway sets one', async () => {
  const envWithoutEnvironment = { REPOSITORY, AUDIENCE, GITHUB_OIDC_JWKS_URL: JWKS_URL };
  const claimsWithoutEnvironment: OidcClaims = { ...validClaims };
  delete claimsWithoutEnvironment.environment;
  const response = await gateway.fetch(
    sessionRequest(signedToken(claimsWithoutEnvironment)),
    envWithoutEnvironment,
  );
  assert.equal(response.status, 200);
  assert.equal(((await response.json()) as { environment: string | null }).environment, null);
});
