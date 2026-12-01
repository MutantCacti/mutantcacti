// mutantcacti.com. Routes: /, /resume, /resume.pdf, /<ref>, /media/<key>, /admin, /sitemap.xml, /robots.txt.
// Files in public/ are served before this runs.

import { Hono } from 'hono'
import { admin } from './admin/routes'
import { build, type Site } from './model'
import { Home } from './pages/Home'
import { NotFound, RefPage } from './pages/RefPage'
import { site as person } from './site'
import { load } from './stores/db'
import { github } from './stores/github'
import { resumePdf } from './stores/pdf'
import { resume } from './stores/resume'

type Env = {
  DB: D1Database
  MEDIA: R2Bucket
  BROWSER: Fetcher
  GITHUB_TOKEN?: string
  GITHUB_FIXTURE?: string // tests only
  RESUME_DOC?: string
  ACCESS_TEAM?: string
  ACCESS_AUD?: string
  ADMIN_DEV?: string
}
type Ctx = { env: Env; executionCtx: { waitUntil(p: Promise<unknown>): void } }

const app = new Hono<{ Bindings: Env }>()

async function data(c: Ctx): Promise<Site> {
  const tables = await load(c.env.DB)
  return build(tables, await github(c.env, tables.refs, c.executionCtx))
}

const cv = (c: Ctx) => resume(c.env, c.executionCtx)

app.get('/', async (c) => c.html(<Home s={await data(c)} cv={(await cv(c)).sheet} />))

// the home page, served with the résumé already open over it
app.get('/resume', async (c) => c.html(<Home s={await data(c)} cv={(await cv(c)).sheet} resume />))

// The résumé as a file to keep: printed from the same cleaned text as /resume.
app.get('/resume.pdf', async (c) => {
  const html = (await cv(c)).page
  try {
    const pdf = await resumePdf(c.env, new URL(c.req.url).origin, html, c.executionCtx)
    return c.body(pdf, 200, {
      'content-type': 'application/pdf',
      'content-disposition': 'attachment; filename="Maxence-Morel-Dierckx-resume.pdf"',
    })
  } catch (e) {
    // never a broken download: say so plainly, and the page is still there
    console.error('résumé PDF:', e)
    return c.text('The PDF could not be made just now. Please try again in a minute, or read the résumé at /resume.', 503, { 'retry-after': '60' })
  }
})

app.route('/admin', admin)

// Pictures and pages uploaded in /admin, kept in R2.
app.get('/media/:key{.+}', async (c) => {
  const obj = await c.env.MEDIA.get(c.req.param('key'))
  if (!obj) return c.notFound()
  const type = obj.httpMetadata?.contentType ?? 'application/octet-stream'
  const headers: Record<string, string> = { 'content-type': type, 'cache-control': 'public, max-age=86400', etag: obj.httpEtag, 'x-content-type-options': 'nosniff' }
  // an uploaded page runs sealed: no origin of its own, so its script can reach neither this site nor its sign-in
  if (type.startsWith('text/html')) headers['content-security-policy'] = 'sandbox allow-scripts allow-popups; frame-ancestors \'self\''
  return c.body(obj.body, 200, headers)
})

app.get('/robots.txt', (c) => c.text(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${person.origin}/sitemap.xml\n`))

app.get('/sitemap.xml', async (c) => {
  const s = await data(c)
  const paths = ['/', '/resume', ...[...s.refs.values()].filter((r) => !r.hidden).map((r) => '/' + encodeURIComponent(r.name))]
  const urls = paths.map((p) => `  <url><loc>${person.origin}${p}</loc></url>`).join('\n')
  return c.body(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, 200, {
    'content-type': 'application/xml; charset=utf-8',
  })
})

app.get('/:name', async (c) => {
  const s = await data(c)
  const r = s.refs.get(c.req.param('name'))
  return r ? c.html(<RefPage s={s} r={r} cv={(await cv(c)).sheet} />) : c.html(<NotFound />, 404)
})

app.notFound((c) => c.html(<NotFound />, 404))

export default app
