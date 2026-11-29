// The résumé, read from its Google Doc (the doc's public Markdown export) and cached for an hour, so edits in
// Drive reach the site without a deploy. Only the cleaned HTML is ever kept (see resume-parse.ts).
// Without RESUME_DOC (local tests) it reads resume-fixture.md, a cleaned copy, so test runs are repeatable.

import fixture from './resume-fixture.md'
import { render } from './resume-parse'

const TTL = 3600

export type Resume = { sheet: string; page: string } // h2 for the sheet over a page, h1 for /resume

const both = (md: string): Resume => ({ sheet: render(md), page: render(md, { page: true }) })

export async function resume(env: { RESUME_DOC?: string }, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Resume> {
  if (!env.RESUME_DOC) return both(fixture)
  const key = new Request(`https://mutantcacti.com/_cache/resume?${env.RESUME_DOC}`)
  const cache = (caches as unknown as { default: Cache }).default
  const hit = await cache.match(key)
  if (hit) return (await hit.json()) as Resume
  try {
    const res = await fetch(`https://docs.google.com/document/d/${env.RESUME_DOC}/export?format=md`, { redirect: 'follow' })
    if (!res.ok) throw new Error(`Google Docs answered ${res.status}`)
    const fresh = both(await res.text())
    const put = cache.put(key, new Response(JSON.stringify(fresh), { headers: { 'cache-control': `max-age=${TTL}` } }))
    if (ctx) ctx.waitUntil(put)
    else await put
    return fresh
  } catch (e) {
    console.error('résumé: using the copy in the repository', e)
    return both(fixture)
  }
}
