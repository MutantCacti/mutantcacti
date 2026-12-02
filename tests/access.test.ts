// node --test tests/   (run by `uv run mc-test unit`)
// /admin trusts only a token signed by Cloudflare Access for this site's application, for my address, still valid.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verify } from '../src/admin/access.ts'

const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const pair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true,
  ['sign', 'verify'],
)
const other = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true,
  ['sign', 'verify'],
)
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' }
const keys = async () => [jwk]
const cfg = { team: 'team', aud: 'aud-1', email: 'owner@example.com' }
const now = Date.now()
const good = { aud: ['aud-1'], iss: 'https://team.cloudflareaccess.com', email: 'owner@example.com', exp: Math.floor(now / 1000) + 600 }

async function token(claims: object, key = pair.privateKey, header: object = { alg: 'RS256', kid: 'k1' }) {
  const body = enc(header) + '.' + enc(claims)
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body))
  return body + '.' + Buffer.from(sig).toString('base64url')
}

test('a valid token for my address lets me in', async () => {
  const r = await verify(await token(good), cfg, keys, now)
  assert.deepEqual(r, { ok: true, email: 'owner@example.com' })
})

test('everything else is refused', async () => {
  const cases: [string, Promise<string> | string | null][] = [
    ['no token', null],
    ['garbage', 'abc'],
    ['signed by another key', token(good, other.privateKey)],
    ['an unknown key id', token(good, pair.privateKey, { alg: 'RS256', kid: 'k2' })],
    ['no signature check (alg none)', token(good, pair.privateKey, { alg: 'none', kid: 'k1' })],
    ['another application', token({ ...good, aud: ['aud-2'] })],
    ['another team', token({ ...good, iss: 'https://evil.cloudflareaccess.com' })],
    ['another person', token({ ...good, email: 'someone@example.com' })],
    ['expired', token({ ...good, exp: Math.floor(now / 1000) - 1 })],
    ['no expiry', token({ ...good, exp: undefined })],
  ]
  for (const [why, t] of cases) {
    const r = await verify(await t, cfg, keys, now)
    assert.equal(r.ok, false, `${why} was let in`)
  }
})

test('with Access not set up, nobody gets in, not even with a good token', async () => {
  const t = await token(good)
  for (const missing of ['team', 'aud', 'email'] as const) {
    const r = await verify(t, { ...cfg, [missing]: undefined }, keys, now)
    assert.equal(r.ok, false, `missing ${missing} let someone in`)
  }
})
