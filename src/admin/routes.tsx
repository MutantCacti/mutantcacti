// /admin: where I update each ref's title, notes and media, and tick each field once it is right.
// Plain forms, one small form per action, each answering with a redirect back to the page it came from.
// Saving refuses any email address, phone number or postcode: the database is saved text too.

import { Hono } from 'hono'
import type { Context } from 'hono'
import { Layout } from '../components/Layout'
import { build, month, type Ref } from '../model'
import { site } from '../site'
import { FIELDS, load, setMedia, setText, setTick, type Field, type Media, type Row } from '../stores/db'
import { github } from '../stores/github'
import { EMAIL, findPrivate, private_ } from '../stores/resume-parse'
import { verify } from './access'

export type AdminEnv = {
  DB: D1Database
  MEDIA: R2Bucket
  GITHUB_TOKEN?: string
  GITHUB_FIXTURE?: string // tests only
  ACCESS_TEAM?: string
  ACCESS_AUD?: string
  ADMIN_DEV?: string // "1" only in local runs (mc-start, mc-test); mc-test privacy fails if it is ever in wrangler.jsonc
}

type C = Context<{ Bindings: AdminEnv }>

const LABELS: Record<Field, string> = { title: 'Title', notes: 'Notes', screenshots: 'Media' }
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']
// an interactive page (a circuit view, say): stored as it is, served sealed (see /media in index.tsx)
const PAGE_TYPES = ['text/html']
const MAX_UPLOAD = 10 * 1024 * 1024
// Refusing a save names what it found and where (by position, never the text itself, which would land in the
// address bar and the logs); admin.js keeps the writing in the box and selects that part.
const refusal = (found: { kind: string; at: number; length: number }) => ({
  note: `Not saved: part of it looks like ${found.kind}. Your text is still in the box, with that part selected.`,
  mark: `${found.at}-${found.length}`,
})
const REFUSED = 'Not saved: part of it looks like an email address, a phone number or an address. Your text is still in the box.'

export const admin = new Hono<{ Bindings: AdminEnv }>()

// ---------- who may come in ----------

admin.use('*', async (c, next) => {
  c.header('cache-control', 'no-store')
  c.header('x-robots-tag', 'noindex, nofollow')
  if (c.env.ADMIN_DEV !== '1') {
    const who = await verify(c.req.header('cf-access-jwt-assertion'), { team: c.env.ACCESS_TEAM, aud: c.env.ACCESS_AUD, email: site.email })
    if (!who.ok) return c.text(`Forbidden: ${who.why}.`, 403)
  }
  // a form posted from another site, riding on my sign-in, is refused
  if (c.req.method === 'POST' && c.req.header('origin') !== new URL(c.req.url).origin) return c.text('Forbidden: posted from another site.', 403)
  await next()
})

// ---------- reading ----------

async function everything(c: C) {
  const tables = await load(c.env.DB)
  const s = build(tables, await github(c.env, tables.refs, c.executionCtx))
  return { rows: tables.refs.filter((r) => r.name !== 'home'), refs: s.refs }
}

// Back to the same section, with the note shown inside it, so the page does not jump to the top.
const back = (c: C, name: string, field: Field, note?: string, mark?: string) =>
  c.redirect(
    `/admin/${encodeURIComponent(name)}?at=${field}${note ? '&note=' + encodeURIComponent(note) : ''}${mark ? '&mark=' + mark : ''}#field-${field}`,
    303,
  )

async function row(c: C): Promise<Row | null> {
  const name = c.req.param('name')
  return (await load(c.env.DB)).refs.find((r) => r.name === name && r.name !== 'home') ?? null
}

// ---------- pages ----------

const Ticks = ({ row }: { row: Row }) => (
  <span class="ticks">
    {FIELDS.map((f) => (
      <span class={row.admin[f] ? 'tick on' : 'tick'}>
        {row.admin[f] ? '✓ ' : ''}
        {LABELS[f]}
      </span>
    ))}
  </span>
)

const AdminPage = ({ title, children }: { title: string; children?: unknown }) => (
  <Layout
    title={`${title} · admin · mutantcacti`}
    description="Admin."
    path="/admin"
    head={
      <>
        <meta name="robots" content="noindex, nofollow" />
        <script src="/admin.js" defer></script>
      </>
    }
  >
    <article class="ref admin">{children as never}</article>
  </Layout>
)

admin.get('/', async (c) => {
  const { rows, refs } = await everything(c)
  const pushed = (r: Row) => refs.get(r.name)?.pushed ?? ''
  const sorted = [...rows].sort((a, b) => pushed(b).localeCompare(pushed(a)))
  const done = rows.filter((r) => FIELDS.every((f) => r.admin[f])).length
  return c.html(
    <AdminPage title="Refs">
      <h1>Admin</h1>
      <p class="when">
        {rows.length} refs, newest push first. {done} with every field ticked.
      </p>
      <ul class="admin-list">
        {sorted.map((r) => {
          const ref = refs.get(r.name)
          return (
            <li>
              <a class="name" href={`/admin/${encodeURIComponent(r.name)}`}>
                {r.title || r.name}
              </a>
              <span class="when">{[ref?.private && 'Private', month(pushed(r))].filter(Boolean).join(' · ')}</span>
              <Ticks row={r} />
            </li>
          )
        })}
      </ul>
    </AdminPage>,
  )
})

const TickForm = ({ row, field }: { row: Row; field: Field }) => (
  <form method="post" action={`/admin/${encodeURIComponent(row.name)}/tick`} class="tickform">
    <input type="hidden" name="field" value={field} />
    <input type="hidden" name="ticked" value={row.admin[field] ? '0' : '1'} />
    <button type="submit" class={row.admin[field] ? 'tickbutton on' : 'tickbutton'} aria-pressed={row.admin[field] ? 'true' : 'false'}
      aria-label={`${row.admin[field] ? 'Untick' : 'Tick'} ${LABELS[field].toLowerCase()}`}>
      {row.admin[field] ? '✓ Untick' : 'Tick'}
    </button>
  </form>
)

// what identifies a media item, so a button pressed in an out-of-date tab cannot act on a different one
const mediaKey = (m: Media) => ('src' in m ? m.src : 'embed' in m ? m.embed : 'youtube:' + m.youtube)
// an upload shows its picture; a link shows the link itself
const isLink = (m: Media) => 'youtube' in m || ('src' in m && /^https?:\/\//.test(m.src))
const linkOf = (m: Media) => ('src' in m ? m.src : 'embed' in m ? m.embed : `https://youtu.be/${m.youtube}`)

admin.get('/:name', async (c) => {
  const r = await row(c)
  if (!r) return c.text('No such ref.', 404)
  const { refs } = await everything(c)
  const ref = refs.get(r.name) as Ref
  const base = `/admin/${encodeURIComponent(r.name)}`
  const note = c.req.query('note')
  const at = c.req.query('at')
  const Flash = ({ field }: { field: Field }) =>
    note && at === field ? (
      <p class="flash" role="status" data-refused={/^(Not saved|Not added|Nothing changed)\b/.test(note) ? 'yes' : undefined} data-mark={c.req.query('mark')}>
        {note}
      </p>
    ) : (
      <p class="flash" role="status" hidden></p>
    )
  const Item = ({ m, i }: { m: Media; i: number }) => (
    <li>
      {isLink(m) ? (
        <a class="preview link" href={linkOf(m)}>
          {linkOf(m)}
        </a>
      ) : 'embed' in m ? (
        <a class="preview link" href={m.embed}>
          Interactive page
        </a>
      ) : (
        <img class="preview" src={'src' in m ? m.src : ''} alt="" />
      )}
      <form method="post" action={`${base}/media/${i}/alt`} class="alt">
        <input type="hidden" name="was" value={mediaKey(m)} />
        <label>
          Alt text
          <textarea name="alt" rows={2} required>
            {m.alt}
          </textarea>
        </label>
        <button type="submit">Save</button>
      </form>
      <form method="post" action={`${base}/media/${i}/remove`} class="remove">
        <input type="hidden" name="was" value={mediaKey(m)} />
        <button type="submit" data-confirm={isLink(m) ? 'Delete this link?' : 'Delete this picture? The file is deleted too.'}>
          Delete
        </button>
      </form>
      <span class="moves">
        <form method="post" action={`${base}/media/${i}/up`}>
          <input type="hidden" name="was" value={mediaKey(m)} />
          <button type="submit" disabled={i === 0} aria-label="Move up">
            Up
          </button>
        </form>
        <form method="post" action={`${base}/media/${i}/down`}>
          <input type="hidden" name="was" value={mediaKey(m)} />
          <button type="submit" disabled={i === r.screenshots.length - 1} aria-label="Move down">
            Down
          </button>
        </form>
      </span>
    </li>
  )
  return c.html(
    <AdminPage title={r.title || r.name}>
      <p class="crumb">
        <a href="/admin">Admin</a> · <a href={'/' + encodeURIComponent(r.name)}>See the page</a>
      </p>
      <h1>{r.title || r.name}</h1>
      <p class="when">
        {[ref.private && 'Private', month(ref.pushed), ref.description && `GitHub says: ${ref.description}`].filter(Boolean).join(' · ')}
      </p>

      <section class="field" id="field-title">
        <h2>Title</h2>
        <div class="line">
          <form method="post" action={`${base}/title`} class="grow">
            <label class="grow">
              <span class="hide">Title</span>
              {/* empty means the page shows GitHub's name, which is why it is the placeholder */}
              <input name="value" value={r.title ?? ''} placeholder={r.name} />
            </label>
            <button type="submit">Save title</button>
          </form>
          <TickForm row={r} field="title" />
        </div>
        <Flash field="title" />
      </section>

      <section class="field" id="field-notes">
        <h2>Notes</h2>
        <form method="post" action={`${base}/notes`} id="notes-form" class="stack">
          <label>
            <span class="hide">Notes</span>
            <textarea name="value" rows={6} placeholder="My words. GitHub's description shows while this is empty.">
              {r.notes ?? ''}
            </textarea>
          </label>
        </form>
        <div class="line">
          <button type="submit" form="notes-form">
            Save notes
          </button>
          <TickForm row={r} field="notes" />
        </div>
        <Flash field="notes" />
      </section>

      <section class="field" id="field-screenshots">
        <h2>Media</h2>
        <ol class="media">
          {r.screenshots.map((m, i) => (
            <Item m={m} i={i} />
          ))}
        </ol>
        <form method="post" action={`${base}/media/add`} enctype="multipart/form-data" class="add upload">
          <label>
            Upload a picture or a page
            <span class="hint">PNG, JPEG, WebP, GIF, AVIF, or an HTML page such as a circuit view; max. 10 MB</span>
            <input type="file" name="file" accept={[...IMAGE_TYPES, ...PAGE_TYPES, '.html'].join(',')} required />
          </label>
          <label>
            Alt text
            <textarea name="alt" rows={2} required placeholder="What the picture shows, for someone who cannot see it"></textarea>
          </label>
          <button type="submit">Upload ↑</button>
        </form>
        <form method="post" action={`${base}/media/add`} enctype="multipart/form-data" class="add link">
          <label>
            Paste a link
            <span class="hint">A YouTube video, or a picture on the web</span>
            <input name="url" type="url" required placeholder="https://something.tld" />
          </label>
          <label>
            Alt text
            <textarea name="alt" rows={2} required placeholder="What it shows, for someone who cannot see it"></textarea>
          </label>
          <button type="submit">Add link</button>
        </form>
        <div class="line">
          <TickForm row={r} field="screenshots" />
        </div>
        <Flash field="screenshots" />
      </section>
    </AdminPage>,
  )
})

// ---------- saving ----------

admin.post('/:name/:field{title|notes}', async (c) => {
  const r = await row(c)
  if (!r) return c.text('No such ref.', 404)
  const field = c.req.param('field') as 'title' | 'notes'
  const value = String((await c.req.parseBody()).value ?? '').trim()
  const found = findPrivate(value)
  if (found) {
    const { note, mark } = refusal(found)
    return back(c, r.name, field, note, mark)
  }
  await setText(c.env.DB, r.name, field, value || null)
  return back(c, r.name, field, `${LABELS[field]} saved.`)
})

admin.post('/:name/tick', async (c) => {
  const r = await row(c)
  if (!r) return c.text('No such ref.', 404)
  const body = await c.req.parseBody()
  const field = String(body.field) as Field
  if (!FIELDS.includes(field)) return c.text('No such field.', 400)
  const ticked = body.ticked === '1'
  await setTick(c.env.DB, r.name, field, ticked)
  return back(c, r.name, field, `${LABELS[field]} ${ticked ? 'ticked' : 'unticked'}.`)
})

/** A YouTube video id, from any of the usual link shapes. */
export function youtube(url: URL): string | null {
  const id =
    url.hostname === 'youtu.be'
      ? url.pathname.slice(1)
      : /(^|\.)youtube(-nocookie)?\.com$/.test(url.hostname)
        ? (url.searchParams.get('v') ?? url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] ?? '')
        : ''
  return /^[\w-]{11}$/.test(id) ? id : null
}

const slug = (s: string) => s.toLowerCase().replace(/[0-9]{4,}/g, '').replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'file'

admin.post('/:name/media/add', async (c) => {
  const r = await row(c)
  if (!r) return c.text('No such ref.', 404)
  const body = await c.req.parseBody()
  const alt = String(body.alt ?? '').trim()
  const link = String(body.url ?? '').trim()
  const file = body.file
  if (!alt) return back(c, r.name, 'screenshots', 'Not added: every picture or video needs alt text.')
  if (private_(alt) || private_(link)) return back(c, r.name, 'screenshots', REFUSED)
  let item: Media
  if (file instanceof File && file.size > 0) {
    const page = PAGE_TYPES.includes(file.type) || /\.html?$/i.test(file.name)
    if (!page && !IMAGE_TYPES.includes(file.type))
      return back(c, r.name, 'screenshots', 'Not added: that file is not a PNG, JPEG, WebP, GIF or AVIF picture, or an HTML page.')
    if (file.size > MAX_UPLOAD) return back(c, r.name, 'screenshots', 'Not added: files can be up to 10 MB.')
    // a page is checked for email addresses (numbers in a data page look too much like phone numbers to judge)
    if (page && EMAIL.test(await file.text())) return back(c, r.name, 'screenshots', 'Not added: that page contains an email address.')
    // named by time in base 36 and a few random letters: no long run of digits, which would read as a phone number
    const stamp = Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(4))].map((b) => String.fromCharCode(97 + (b % 26))).join('')
    const key = `${slug(r.name)}/${stamp}-${slug(file.name)}`
    await c.env.MEDIA.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: page ? 'text/html; charset=utf-8' : file.type } })
    item = page ? { embed: `/media/${key}`, alt } : { src: `/media/${key}`, alt }
  } else if (link) {
    let url: URL
    try {
      url = new URL(link)
    } catch {
      return back(c, r.name, 'screenshots', 'Not added: that is not a link.')
    }
    if (url.protocol !== 'https:') return back(c, r.name, 'screenshots', 'Not added: links must start with https://.')
    const id = youtube(url)
    item = id ? { youtube: id, alt } : { src: url.href, alt }
  } else return back(c, r.name, 'screenshots', 'Not added: choose a file or paste a link.')
  await setMedia(c.env.DB, r.name, [...r.screenshots, item])
  return back(c, r.name, 'screenshots', 'Added.')
})

admin.post('/:name/media/:i{[0-9]+}/:op{alt|up|down|remove}', async (c) => {
  const r = await row(c)
  if (!r) return c.text('No such ref.', 404)
  const i = Number(c.req.param('i'))
  const op = c.req.param('op')
  const media = [...r.screenshots]
  const body = await c.req.parseBody()
  if (i >= media.length || String(body.was ?? '') !== mediaKey(media[i]))
    return back(c, r.name, 'screenshots', 'Nothing changed: the media list had changed since this page was loaded.')
  if (op === 'alt') {
    const alt = String(body.alt ?? '').trim()
    if (!alt) return back(c, r.name, 'screenshots', 'Not saved: alt text cannot be empty.')
    if (private_(alt)) return back(c, r.name, 'screenshots', REFUSED)
    media[i] = { ...media[i], alt }
  } else if (op === 'remove') {
    const [gone] = media.splice(i, 1)
    const stored = 'src' in gone ? gone.src : 'embed' in gone ? gone.embed : ''
    if (stored.startsWith('/media/')) await c.env.MEDIA.delete(stored.slice('/media/'.length))
  } else {
    const j = op === 'up' ? i - 1 : i + 1
    if (j < 0 || j >= media.length) return back(c, r.name, 'screenshots')
    ;[media[i], media[j]] = [media[j], media[i]]
  }
  await setMedia(c.env.DB, r.name, media)
  return back(c, r.name, 'screenshots', op === 'alt' ? 'Alt text saved.' : op === 'remove' ? 'Removed.' : 'Moved.')
})
