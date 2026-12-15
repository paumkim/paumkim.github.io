/**
 * RS256 verification for GitHub Actions OIDC tokens.
 *
 * GitHub signs each token with its own RSA key and publishes the public keys
 * as a JWKS. WebCrypto does the verification, so the gateway needs no
 * dependency and no stored key of its own.
 */

import type { OidcClaims } from './claims';

export interface JsonWebKeySet {
  keys: (JsonWebKey & { kid?: string })[];
}

interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

/** Decode one base64url JWT segment (header, payload or signature). */
export function decodeBase64Url(segment: string): Uint8Array<ArrayBuffer> {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function decodeJson<T>(segment: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(segment))) as T;
}

/**
 * Verify the RS256 signature against `jwks` and return the claims.
 * Throws when the token is malformed, unsigned by a known key, or tampered with.
 * Claim *content* is checked separately by `checkClaims`.
 */
export async function verifyJwt(token: string, jwks: JsonWebKeySet): Promise<OidcClaims> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('malformed token: expected three segments');
  }
  const [encodedHeader, encodedPayload, encodedSignature] = parts as [string, string, string];
  const header = decodeJson<JwtHeader>(encodedHeader);

  if (header.alg !== 'RS256') {
    throw new Error(`unsupported algorithm: ${header.alg ?? 'none'}`);
  }
  const jwk = jwks.keys.find((key) => key.kid === header.kid);
  if (!jwk) {
    throw new Error(`no published key for kid ${header.kid ?? '(none)'}`);
  }

  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const signed = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
  const signature = decodeBase64Url(encodedSignature);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, signed);
  if (!valid) {
    throw new Error('invalid signature');
  }

  return decodeJson<OidcClaims>(encodedPayload);
}
