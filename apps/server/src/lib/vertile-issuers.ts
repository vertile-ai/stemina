import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

// Play checks the issuer even when another host has the same signing keys.
export function vertileTokenVerifier(
  issuer: string,
  audience: string,
  jwks: JWTVerifyGetKey = createRemoteJWKSet(new URL('/api/auth/jwks', issuer)),
) {
  return (token: string) => jwtVerify(token, jwks, { issuer, audience }).catch(() => null);
}
