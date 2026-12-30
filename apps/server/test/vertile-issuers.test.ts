import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { vertileTokenVerifier } from '../src/lib/vertile-issuers';

const OLD = 'https://auth.vertile.ai';
const PLAY = 'https://auth.stemina.com.au';
const API = 'https://play.stemina.com.au';

async function keys() {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'EdDSA' };
  return { privateKey, jwks: createLocalJWKSet({ keys: [jwk] }) };
}
const sign = (privateKey: CryptoKey, iss: string, aud = API, extra: Record<string, unknown> = {}) =>
  new SignJWT({ product_id: 'stemina-play', ...extra }).setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
    .setIssuer(iss).setAudience(aud).setSubject('user-1').setIssuedAt().setExpirationTime('5m').sign(privateKey);

test('Play rejects tokens from the retired issuer even with the same signing key', async () => {
  const { privateKey, jwks } = await keys();
  const verify = vertileTokenVerifier(PLAY, API, jwks);
  assert.equal((await verify(await sign(privateKey, PLAY)))?.payload.sub, 'user-1');
  assert.equal(await verify(await sign(privateKey, OLD)), null);
});

test('a wrong audience, a foreign key or a malformed token is refused', async () => {
  const { privateKey, jwks } = await keys();
  const other = await keys();
  const verify = vertileTokenVerifier(PLAY, API, jwks);
  assert.equal(await verify(await sign(privateKey, PLAY, 'https://classes.stemina.com.au')), null);
  assert.equal(await verify(await sign(other.privateKey, PLAY)), null);
  assert.equal(await verify('not-a-jwt'), null);
});
