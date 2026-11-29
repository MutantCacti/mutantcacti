// One page per ref. The GitHub link lives here, and only for a public ref.

import { Layout } from '../components/Layout'
import { Kids, Name, Rec } from '../components/parts'
import { note, recommend, when, type Ref, type Site } from '../model'
import { site } from '../site'

const Gallery = ({ r }: { r: Ref }) => (
  <div class="gallery">
    {r.shots.map((m) =>
      'src' in m ? (
        <img src={m.src} alt={m.alt} />
      ) : (
        <iframe
          class="video"
          src={`https://www.youtube-nocookie.com/embed/${m.youtube}`}
          title={m.alt}
          loading="lazy"
          allow="encrypted-media; picture-in-picture"
          allowfullscreen
        ></iframe>
      ),
    )}
  </div>
)

export const RefPage = ({ s, r, cv }: { s: Site; r: Ref; cv: string }) => (
  <Layout
    title={`${r.title} · mutantcacti`}
    description={note(r) || `${r.title}, a project by ${site.name}.`}
    path={'/' + encodeURIComponent(r.name)}
    sheet={cv}
  >
    <article id="ref" class="ref">
      {r.up && (
        <p class="crumb">
          in <Name r={r.up} />
        </p>
      )}
      <h1>{r.title}</h1>
      {r.description && <p class="tagline">{r.description}</p>}
      {(when(r) || r.url) && (
        <p class="when">
          {when(r)}
          {when(r) && r.url && ' · '}
          {r.url && <a href={r.url}>GitHub</a>}
        </p>
      )}
      {r.shots.length > 0 && <Gallery r={r} />}
      {r.notes && <p class="notes">{r.notes}</p>}
      <Kids r={r} />
      <nav class="recs" aria-label="More projects">
        {recommend(s, r).map((x) => (
          <Rec r={x} />
        ))}
      </nav>
    </article>
  </Layout>
)

export const NotFound = () => (
  <Layout title="Not found · mutantcacti" description="There is no page here." path="/404">
    <article class="ref">
      <h1>Nothing here</h1>
      <p>
        That page doesn't exist. <a href="/">Back to the start</a>.
      </p>
    </article>
  </Layout>
)
