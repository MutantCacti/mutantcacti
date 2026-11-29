// The site's own data: the three tables in migrations/0001_init.sql, loaded whole (they are small).

export type Media = { src: string; alt: string } | { youtube: string; alt: string }

export type Row = {
  id: number
  name: string
  title: string | null
  notes: string | null
  screenshots: Media[]
  is_private: boolean
  github_url: string | null
}

export type Tables = {
  refs: Row[]
  down: Map<number, number[]> // ref id -> its children's ids, in order
  up: Map<number, number[]> // ref id -> its parents' ids, in order
}

type RawRow = Omit<Row, 'screenshots' | 'is_private'> & { screenshots: string | null; is_private: number | null }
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
    db.prepare('SELECT id, name, title, notes, screenshots, is_private, github_url FROM ref ORDER BY id'),
    db.prepare('SELECT ref_id, down_id AS other FROM ref_down ORDER BY ref_id, "order"'),
    db.prepare('SELECT ref_id, up_id AS other FROM ref_up ORDER BY ref_id, "order"'),
  ])
  return {
    refs: (refs.results as RawRow[]).map((r) => ({
      ...r,
      screenshots: r.screenshots ? (JSON.parse(r.screenshots) as Media[]) : [],
      is_private: !!r.is_private,
    })),
    down: group(down.results as Edge[]),
    up: group(up.results as Edge[]),
  }
}
