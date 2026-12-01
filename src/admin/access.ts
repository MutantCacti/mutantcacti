// Who may open /admin. Cloudflare Access signs me in (a one-time code to my email) and sends the Worker a signed
// token in the Cf-Access-Jwt-Assertion header. The Worker checks that token itself, so /admin stays shut even if
// Access were switched off or misconfigured. Anything missing or wrong means no.
// Plain TypeScript with no imports, so tests can run it directly with `node --test`.

export type AccessConfig = {
  team?: string // ACCESS_TEAM: the Zero Trust team name, as in <team>.cloudflareaccess.com
  aud?: string // ACCESS_AUD: the Access application's audience tag
  email?: string // the one address allowed in
}

type Jwk = JsonWebKey & { kid?: string }
export type KeySource = (team: string, fresh?: boolean) => Promise<Jwk[]>

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)))

let cached: { team: string; at: number; keys: Jwk[] } | null = null

/** Access's public keys for the team, kept for an hour. */
export const accessKeys: KeySource = async (team, fresh = false) => {
  if (!fresh && cached && cached.team === team && Date.now() - cached.at < 3_600_000) return cached.keys
  const res = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`)
  if (!res.ok) throw new Error(`Access keys answered ${res.status}`)
  const keys = ((await res.json()) as { keys: Jwk[] }).keys
  cached = { team, at: Date.now(), keys }
  return keys
}

/** The signed-in email, or a reason the request is refused. */
export async function verify(token: string | null | undefined, cfg: AccessConfig, keys: KeySource = accessKeys, now = Date.now()) {
  if (!cfg.team || !cfg.aud || !cfg.email) return { ok: false as const, why: 'Access is not set up for this site' }
  if (!token) return { ok: false as const, why: 'not signed in through Cloudflare Access' }
  const parts = token.split('.')
  if (parts.length !== 3) return { ok: false as const, why: 'not a token' }
  let header: { alg?: string; kid?: string }
  let claims: { aud?: string | string[]; exp?: number; nbf?: number; iss?: string; email?: string }
  try {
    header = json(parts[0])
    claims = json(parts[1])
  } catch {
    return { ok: false as const, why: 'not a token' }
  }
  if (header.alg !== 'RS256') return { ok: false as const, why: 'unexpected signature type' }
  // Access rotates its keys: a key we have not seen means fetch them again once, not an hour locked out
  const jwk = (await keys(cfg.team)).find((k) => k.kid === header.kid) ?? (await keys(cfg.team, true)).find((k) => k.kid === header.kid)
  if (!jwk) return { ok: false as const, why: 'signed with an unknown key' }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  const signed = new TextEncoder().encode(parts[0] + '.' + parts[1])
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(parts[2]), signed)))
    return { ok: false as const, why: 'bad signature' }
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if (!auds.includes(cfg.aud)) return { ok: false as const, why: 'meant for another application' }
  if (claims.iss !== `https://${cfg.team}.cloudflareaccess.com`) return { ok: false as const, why: 'issued by another team' }
  const seconds = Math.floor(now / 1000)
  if (!claims.exp || claims.exp < seconds) return { ok: false as const, why: 'expired' }
  if (claims.nbf && claims.nbf > seconds + 60) return { ok: false as const, why: 'not valid yet' }
  if ((claims.email ?? '').toLowerCase() !== cfg.email.toLowerCase()) return { ok: false as const, why: 'not the site owner' }
  return { ok: true as const, email: claims.email! }
}
