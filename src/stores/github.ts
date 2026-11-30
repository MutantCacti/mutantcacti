// What GitHub says about each ref: description, last push, privacy, an organisation's picture, and my bio.
// One GraphQL request for everything, cached for ten minutes. Nothing here is written to the database.
// Without a GITHUB_TOKEN, or when GitHub refuses it (expired), pages draw without GitHub's details.
// Tests pass a fixed answer as GITHUB_FIXTURE (tests/fixtures/github.json) so their runs are repeatable.
import type { Row } from './db'

export type Live = { private?: boolean; pushed?: string; description?: string; avatar?: string }
export type GitHub = { bio: string; refs: Record<string, Live> }

const PROFILE = 'MutantCacti'
const TTL = 600

// A private repository gives its name, that it is private and its push date; its description is dropped here,
// at the source, so no page can show it by mistake.
function publicView(live: Live): Live {
  return live.private ? { private: true, pushed: live.pushed } : live
}

function target(url: string | null): { owner: string; repo?: string } | null {
  const m = url?.match(/^https:\/\/github\.com\/([^/]+)(?:\/([^/]+))?\/?$/)
  return m ? { owner: m[1], repo: m[2] } : null
}

function query(rows: Row[]): { text: string; names: string[] } {
  const parts: string[] = [`profile: user(login: ${JSON.stringify(PROFILE)}) { bio }`]
  const names: string[] = []
  for (const r of rows) {
    const t = target(r.github_url)
    if (!t) continue
    const alias = `r${names.length}`
    names.push(r.name)
    parts.push(
      t.repo
        ? `${alias}: repository(owner: ${JSON.stringify(t.owner)}, name: ${JSON.stringify(t.repo)}) { description pushedAt isPrivate }`
        : `${alias}: organization(login: ${JSON.stringify(t.owner)}) { avatarUrl repositories(first: 1, orderBy: {field: PUSHED_AT, direction: DESC}) { nodes { pushedAt } } }`,
    )
  }
  return { text: `query { ${parts.join('\n')} }`, names }
}

type Answer = {
  profile?: { bio: string | null } | null
  [alias: string]:
    | { description?: string | null; pushedAt?: string | null; isPrivate?: boolean; avatarUrl?: string; repositories?: { nodes: { pushedAt: string }[] } }
    | { bio: string | null }
    | null
    | undefined
}

async function ask(token: string, rows: Row[]): Promise<GitHub> {
  const q = query(rows)
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'mutantcacti.com' },
    body: JSON.stringify({ query: q.text }),
  })
  // An expired or revoked token answers 401 with no data: say so, and let the caller fall back.
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
  // Errors for single fields (a repository the token cannot see) come back beside partial data; keep the data.
  const body = (await res.json()) as { data?: Answer; errors?: { message: string }[] }
  if (!body.data) throw new Error(`GitHub gave no data: ${body.errors?.[0]?.message ?? 'no reason'}`)
  const data = body.data
  const refs: Record<string, Live> = {}
  q.names.forEach((name, i) => {
    const n = data[`r${i}`] as Exclude<Answer[string], { bio: string | null }>
    if (!n) return
    const pushed = (n.pushedAt ?? n.repositories?.nodes[0]?.pushedAt ?? '').slice(0, 10) || undefined
    refs[name] = publicView({
      private: n.isPrivate || undefined,
      pushed,
      description: n.description || undefined,
      avatar: n.avatarUrl,
    })
  })
  return { bio: data.profile?.bio ?? '', refs }
}

const NOTHING: GitHub = { bio: '', refs: {} }

function fromFixture(text: string): GitHub {
  const fixture = JSON.parse(text) as GitHub
  const refs: Record<string, Live> = {}
  for (const [name, live] of Object.entries(fixture.refs)) refs[name] = publicView(live)
  return { bio: fixture.bio, refs }
}

type Env = { GITHUB_TOKEN?: string; GITHUB_FIXTURE?: string }

export async function github(env: Env, rows: Row[], ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<GitHub> {
  if (env.GITHUB_FIXTURE) return fromFixture(env.GITHUB_FIXTURE)
  if (!env.GITHUB_TOKEN) return NOTHING
  const key = new Request('https://mutantcacti.com/_cache/github?' + rows.map((r) => r.github_url ?? '').join(','))
  const cache = (caches as unknown as { default: Cache }).default
  const hit = await cache.match(key)
  if (hit) return (await hit.json()) as GitHub
  let fresh: GitHub
  try {
    fresh = await ask(env.GITHUB_TOKEN, rows)
  } catch (e) {
    // the page still draws, without GitHub's details, and nothing is cached, so a new token takes effect at once
    console.error('github: drawing without GitHub;', e)
    return NOTHING
  }
  const put = cache.put(key, new Response(JSON.stringify(fresh), { headers: { 'cache-control': `max-age=${TTL}` } }))
  if (ctx) ctx.waitUntil(put)
  else await put
  return fresh
}
