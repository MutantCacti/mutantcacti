// Joins the database (what I write) with GitHub (what GitHub says) into the refs the pages draw.

import { pictures, type Media, type Tables } from './stores/db'
import type { GitHub } from './stores/github'

export type Ref = {
  name: string
  title: string
  notes: string
  shots: Media[]
  private: boolean
  description: string // GitHub's; always empty for a private ref
  pushed: string // YYYY-MM-DD, or empty
  url: string // the GitHub link; always empty for a private ref
  pic: string // an organisation's picture
  up: Ref | null // the first parent that is not home
  down: Ref[]
  hidden: boolean // listed only under a private parent, which shows no children: kept out of the sitemap and suggestions
}

export type Site = {
  bio: string
  refs: Map<string, Ref>
  top: Ref[] // the three cards
  list: Ref[] // the rest of home's order
  rest: Ref[] // refs with no parent, newest push first
}

const HOME = 'home'

export function build(t: Tables, gh: GitHub): Site {
  const byId = new Map<number, Ref>()
  const refs = new Map<string, Ref>()
  for (const row of t.refs) {
    const live = gh.refs[row.name] ?? {}
    const priv = live.private ?? row.is_private
    const r: Ref = {
      name: row.name,
      title: row.title || row.name,
      notes: row.notes ?? '',
      shots: row.screenshots,
      private: priv,
      description: priv ? '' : (live.description ?? ''),
      pushed: live.pushed ?? '',
      url: priv ? '' : (row.github_url ?? ''),
      pic: live.avatar ?? '',
      up: null,
      down: [],
      hidden: false,
    }
    byId.set(row.id, r)
    refs.set(r.name, r)
  }
  const home = refs.get(HOME)
  const homeId = t.refs.find((r) => r.name === HOME)?.id
  const hasParent = new Set<number>()
  for (const [id, kids] of t.down) {
    const r = byId.get(id)
    if (r) r.down = kids.map((k) => byId.get(k)).filter((k): k is Ref => !!k)
    for (const k of kids) if (id !== homeId) hasParent.add(k)
  }
  for (const [id, ups] of t.up) {
    const r = byId.get(id)
    const first = ups.map((u) => byId.get(u)).find((u) => u && u.name !== HOME)
    if (r && first) r.up = first
  }
  // a ref whose every parent is private is shown nowhere: a private ref lists no children
  const parents = new Map<Ref, Ref[]>()
  for (const r of byId.values()) for (const k of r.down) if (r.name !== HOME) parents.set(k, [...(parents.get(k) ?? []), r])
  for (const [k, ps] of parents) if (ps.every((p) => p.private)) k.hidden = true
  const order = home?.down ?? []
  const inOrder = new Set(order)
  // Ties keep the database's order, so the page is the same on every load.
  const rest = t.refs
    .filter((row) => row.name !== HOME && !hasParent.has(row.id))
    .map((row) => byId.get(row.id)!)
    .filter((r) => !inOrder.has(r))
    .sort((a, b) => b.pushed.localeCompare(a.pushed))
  refs.delete(HOME)
  return { bio: gh.bio, refs, top: order.slice(0, 3), list: order.slice(3), rest }
}

// "Sept 2026". Written out rather than left to Intl, whose short months differ between runtimes.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
export function month(date: string): string {
  const m = date.match(/^(\d{4})-(\d{2})/)
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ''
}

export const note = (r: Ref) => r.notes || r.description
export const when = (r: Ref) => [r.private ? 'Private' : '', month(r.pushed)].filter(Boolean).join(' · ')

// Recommendations at the foot of a ref's page: siblings first, then home's order, then the newest of the rest.
// Only projects with a picture, so the strip never shows empty frames; never one hidden under a private parent.
export function recommend(site: Site, r: Ref, n = 4): Ref[] {
  const pool = [...(r.up && !r.up.private ? r.up.down : []), ...site.top, ...site.list, ...site.rest]
  return [...new Set(pool)].filter((x) => x !== r && x !== r.up && !x.hidden && pictures(x.shots).length > 0).slice(0, n)
}
