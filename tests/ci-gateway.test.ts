import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { checkClaims, OIDC_ISSUER, type ExpectedClaims, type OidcClaims } from '../workers/ci-gateway/src/claims.ts';
import { decodeBase64Url, verifyJwt } from '../workers/ci-gateway/src/jwt.ts';

const NOW = 1_800_000_000;

const validClaims: OidcClaims = {
  iss: OIDC_ISSUER,
  aud: 'ci-gateway',
  exp: NOW + 300,
  nbf: NOW - 30,
  repository: 'paumkim/paumkim.github.io',
  ref: 'refs/heads/main',
  environment: 'production',
  sub: 'repo:paumkim/paumkim.github.io:environment:production',
};

const expected: ExpectedClaims = {
  repository: 'paumkim/paumkim.github.io',
  audience: 'ci-gateway',
  environment: 'production',
  ref: 'refs/heads/main',
  now: NOW,
};

test('checkClaims accepts a token for the expected repository, ref and environment', () => {
  assert.deepEqual(checkClaims(validClaims, expected), []);
});

test('checkClaims rejects a token from another repository', () => {
  const errors = checkClaims({ ...validClaims, repository: 'attacker/fork' }, expected);
  assert.ok(errors.some((error) => error.startsWith('repository:')));
});

test('checkClaims rejects a token minted for another audience', () => {
  const errors = checkClaims({ ...validClaims, aud: 'some-other-service' }, expected);
  assert.ok(errors.some((error) => error.startsWith('audience:')));
});

test('checkClaims rejects an expired token', () => {
  const errors = checkClaims({ ...validClaims, exp: NOW - 1 }, expected);
  assert.ok(errors.some((error) => error.includes('expired')));
});

test('checkClaims rejects a token from another ref', () => {
  const errors = checkClaims({ ...validClaims, ref: 'refs/heads/some-branch' }, expected);
  assert.ok(errors.some((error) => error.startsWith('ref:')));
});

test('checkClaims rejects a token from outside the required environment', () => {
  const errors = checkClaims({ ...validClaims, environment: undefined }, expected);
  assert.ok(errors.some((error) => error.startsWith('environment:')));
});

test('checkClaims rejects a token that is not valid yet', () => {
  const errors = checkClaims({ ...validClaims, nbf: NOW + 600 }, expected);
  assert.ok(errors.some((error) => error.includes('not valid yet')));
});

function signedToken(claims: OidcClaims): { token: string; jwks: { keys: JsonWebKey[] } } {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' };
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-key', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), privateKey).toString('base64url');
  return { token: `${header}.${payload}.${signature}`, jwks: { keys: [jwk] } };
}

test('verifyJwt accepts a token signed by the published key', async () => {
  const { token, jwks } = signedToken(validClaims);
  const claims = await verifyJwt(token, jwks);
  assert.equal(claims.repository, validClaims.repository);
});

test('verifyJwt rejects a tampered payload', async () => {
  const { token, jwks } = signedToken(validClaims);
  const [header, , signature] = token.split('.') as [string, string, string];
  const tampered = Buffer.from(JSON.stringify({ ...validClaims, repository: 'attacker/fork' })).toString('base64url');
  await assert.rejects(() => verifyJwt(`${header}.${tampered}.${signature}`, jwks), /invalid signature/);
});

test('verifyJwt rejects an unknown key id', async () => {
  const { token } = signedToken(validClaims);
  await assert.rejects(() => verifyJwt(token, { keys: [] }), /no published key/);
});

test('checkClaims rejects a token from another issuer', () => {
  const errors = checkClaims({ ...validClaims, iss: 'https://evil.example' }, expected);
  assert.ok(errors.some((error) => error.startsWith('issuer:')));
});

test('checkClaims accepts the expected audience inside an audience array', () => {
  assert.deepEqual(checkClaims({ ...validClaims, aud: ['other-service', 'ci-gateway'] }, expected), []);
});

test('checkClaims treats a token without expiry as expired', () => {
  const errors = checkClaims({ ...validClaims, exp: undefined }, expected);
  assert.ok(errors.some((error) => error.includes('expired')));
});

test('checkClaims tolerates nbf inside the 60s skew allowance', () => {
  assert.deepEqual(checkClaims({ ...validClaims, nbf: NOW + 30 }, expected), []);
});

test('checkClaims only checks ref and environment when expected names them', () => {
  const loose: ExpectedClaims = { repository: 'paumkim/paumkim.github.io', audience: 'ci-gateway', now: NOW };
  assert.deepEqual(checkClaims({ ...validClaims, ref: 'refs/heads/other', environment: 'staging' }, loose), []);
});

function unsignedToken(header: object): string {
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(validClaims)).toString('base64url');
  return `${encodedHeader}.${encodedPayload}.${Buffer.from('signature').toString('base64url')}`;
}

test('verifyJwt rejects a token that is not three segments', async () => {
  await assert.rejects(() => verifyJwt('not-a-jwt', { keys: [] }), /malformed token/);
});

test('verifyJwt rejects an alg-none token before looking at keys', async () => {
  await assert.rejects(() => verifyJwt(unsignedToken({ alg: 'none' }), { keys: [] }), /unsupported algorithm: none/);
});

test('verifyJwt rejects an HS256 header: only RS256 is accepted', async () => {
  await assert.rejects(
    () => verifyJwt(unsignedToken({ alg: 'HS256', kid: 'test-key' }), { keys: [] }),
    /unsupported algorithm: HS256/,
  );
});

test('verifyJwt rejects an RS256 header that names no key id', async () => {
  await assert.rejects(() => verifyJwt(unsignedToken({ alg: 'RS256' }), { keys: [] }), /no published key for kid \(none\)/);
});

test('decodeBase64Url reads unpadded base64url segments', () => {
  const bytes = decodeBase64Url(Buffer.from('hi?').toString('base64url'));
  assert.equal(new TextDecoder().decode(bytes), 'hi?');
});
