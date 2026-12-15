/**
 * Claim checks for GitHub Actions OIDC tokens.
 *
 * A valid signature only proves GitHub issued the token; these checks decide
 * whether it was issued for the repository, branch and environment this
 * gateway is willing to serve. Pure functions on purpose: the rules are the
 * part worth testing without a network.
 */

export interface OidcClaims {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  iat?: number;
  sub?: string;
  repository?: string;
  ref?: string;
  environment?: string;
  run_id?: string;
  event_name?: string;
  [claim: string]: unknown;
}

export interface ExpectedClaims {
  repository: string;
  audience: string;
  environment?: string | undefined;
  ref?: string;
  /** Seconds since the epoch; injectable so tests do not depend on the clock. */
  now?: number;
}

export const OIDC_ISSUER = 'https://token.actions.githubusercontent.com';

/**
 * Return the reasons `claims` are not acceptable; an empty array means valid.
 * Every expected value must match, and the token must be inside its lifetime.
 */
export function checkClaims(claims: OidcClaims, expected: ExpectedClaims): string[] {
  const errors: string[] = [];
  const now = expected.now ?? Math.floor(Date.now() / 1000);

  if (claims.iss !== OIDC_ISSUER) {
    errors.push(`issuer: expected ${OIDC_ISSUER}`);
  }

  const audiences = Array.isArray(claims.aud) ? claims.aud : claims.aud ? [claims.aud] : [];
  if (!audiences.includes(expected.audience)) {
    errors.push(`audience: expected ${expected.audience}`);
  }

  if (typeof claims.exp !== 'number' || claims.exp <= now) {
    errors.push('token is expired or has no expiry');
  }
  if (typeof claims.nbf === 'number' && claims.nbf > now + 60) {
    errors.push('token is not valid yet');
  }

  if (claims.repository !== expected.repository) {
    errors.push(`repository: expected ${expected.repository}`);
  }
  if (expected.ref !== undefined && claims.ref !== expected.ref) {
    errors.push(`ref: expected ${expected.ref}`);
  }
  if (expected.environment !== undefined && claims.environment !== expected.environment) {
    errors.push(`environment: expected ${expected.environment}`);
  }

  return errors;
}
