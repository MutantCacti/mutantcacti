// The site's own data: the three tables in migrations/0001_init.sql, loaded whole (they are small).

// A picture, a YouTube video, or an interactive page (an HTML file uploaded in /admin, shown in a sealed frame).
export type Media = { src: string; alt: string } | { youtube: string; alt: string } | { embed: string; alt: string }

// What can stand for a ref in a strip of pictures: a picture or a video's still, never an interactive page.
export const still = (m: Media): string | null =>
  'src' in m ? m.src : 'youtube' in m ? `https://i.ytimg.com/vi/${m.youtube}/hqdefault.jpg` : null
export const pictures = (media: Media[]) => media.filter((m) => still(m) !== null)

// The fields of a ref that /admin can edit and tick.
export const FIELDS = ['title', 'notes', 'screenshots'] as const
export type Field = (typeof FIELDS)[number]
export type Admin = Partial<Record<Field, boolean>> // true when I have ticked that field

export type Row = {
  id: number
  name: string
  title: string | null
  notes: string | null
  screenshots: Media[]
  is_private: boolean
  github_url: string | null
  admin: Admin
}

export type Tables = {
  refs: Row[]
  down: Map<number, number[]> // ref id -> its children's ids, in order
  up: Map<number, number[]> // ref id -> its parents' ids, in order
}

type RawRow = Omit<Row, 'screenshots' | 'is_private' | 'admin'> & { screenshots: string | null; is_private: number | null; admin: string | null }
type Edge = { ref_id: number; other: number }

function group(edges: Edge[]): Map<number, number[]> {
  const m = new Map<number, number[]>()
  for (const e of edges) {
    const list = m.get(e.ref_id) ?? []
    list.push(e.other)
    m.set(e.ref_id, list)
  }
  return m
}

export async function load(db: D1Database): Promise<Tables> {
  const [refs, down, up] = await db.batch([
    db.prepare('SELECT id, name, title, notes, screenshots, is_private, github_url, admin FROM ref ORDER BY id'),
    db.prepare('SELECT ref_id, down_id AS other FROM ref_down ORDER BY ref_id, "order"'),
    db.prepare('SELECT ref_id, up_id AS other FROM ref_up ORDER BY ref_id, "order"'),
  ])
  return {
    refs: (refs.results as RawRow[]).map((r) => ({
      ...r,
      screenshots: r.screenshots ? (JSON.parse(r.screenshots) as Media[]) : [],
      is_private: !!r.is_private,
      admin: r.admin ? (JSON.parse(r.admin) as Admin) : {},
    })),
    down: group(down.results as Edge[]),
    up: group(up.results as Edge[]),
  }
}

// ---------- writes, used only by /admin ----------

export async function setText(db: D1Database, name: string, field: 'title' | 'notes', value: string | null) {
  const column = field === 'title' ? 'title' : 'notes'   // never a column name from the request
  await db.prepare(`UPDATE ref SET ${column} = ?1 WHERE name = ?2`).bind(value, name).run()
}

export async function setMedia(db: D1Database, name: string, media: Media[]) {
  await db.prepare('UPDATE ref SET screenshots = ?1 WHERE name = ?2').bind(media.length ? JSON.stringify(media) : null, name).run()
}

export async function setTick(db: D1Database, name: string, field: Field, ticked: boolean) {
  const path = '$.' + field
  const sql = ticked
    ? 'UPDATE ref SET admin = json_set(admin, ?1, json(\'true\')) WHERE name = ?2'
    : 'UPDATE ref SET admin = json_remove(admin, ?1) WHERE name = ?2'
  await db.prepare(sql).bind(path, name).run()
}
