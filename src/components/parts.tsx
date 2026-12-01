// The small pieces every list is made of. Every ref links to its own page at /<name>.

import type { Media } from '../stores/db'
import { note, when, type Ref } from '../model'

const href = (r: Ref) => '/' + encodeURIComponent(r.name)

// A video in a strip of pictures shows YouTube's still of it.
export const still = (m: Media) => ('src' in m ? m.src : `https://i.ytimg.com/vi/${m.youtube}/hqdefault.jpg`)

export const Name = ({ r }: { r: Ref }) => <a href={href(r)}>{r.title}</a>

export const When = ({ r, tag }: { r: Ref; tag: 'p' | 'span' }) => {
  const Tag = tag
  return <Tag class="when">{when(r)}</Tag>
}

// Screenshots belong to the site, so they show for private refs too. Each links to its ref's page.
export const Shots = ({ r, cls, n }: { r: Ref; cls: string; n?: number }) => (
  <div class={cls}>
    {r.shots.slice(0, n).map((m) => (
      <a class="shot" href={href(r)}>
        <img src={still(m)} alt={m.alt} loading="lazy" />
      </a>
    ))}
  </div>
)

export const TopCard = ({ r }: { r: Ref }) => (
  <li id={'p-' + r.name}>
    {r.shots.length > 0 && <Shots r={r} cls="hero" n={1} />}
    <h2>
      <Name r={r} />
    </h2>
    {note(r) && <p class="note">{note(r)}</p>}
    <When r={r} tag="p" />
  </li>
)

export const Kids = ({ r }: { r: Ref }) =>
  r.down.length > 0 && !r.private ? (
    <ul class="kids">
      {r.down.map((k) => (
        <li id={'p-' + k.name}>
          <span class="name">
            <Name r={k} />
          </span>
          <When r={k} tag="span" />
        </li>
      ))}
    </ul>
  ) : null

// A row of the ordered list. With screenshots: the description sits beside the first, top-aligned, and the rest
// run down below it; on a phone they become a strip under the description that scrolls sideways.
export const Row = ({ r }: { r: Ref }) => (
  <li id={'p-' + r.name} class={r.shots.length ? 'with-shots' : undefined}>
    <span class="name">
      {r.pic && <img class="pic" src={r.pic} alt="" />}
      <Name r={r} />
    </span>
    <When r={r} tag="span" />
    <span class="note">{note(r)}</span>
    {r.shots.length > 0 && <Shots r={r} cls="shots" />}
    <Kids r={r} />
  </li>
)

export const Small = ({ r }: { r: Ref }) => (
  <li id={'p-' + r.name}>
    <span class="name">
      <Name r={r} />
    </span>
    <When r={r} tag="span" />
    {note(r) && <span class="note">{note(r)}</span>}
    {r.shots.length > 0 && <Shots r={r} cls="shots" />}
  </li>
)

export const Rec = ({ r }: { r: Ref }) => (
  <a class="rec" href={href(r)}>
    {r.shots.length > 0 && <img src={still(r.shots[0])} alt="" />}
    <span class="name">{r.title}</span>
  </a>
)
