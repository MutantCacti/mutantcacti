// One page per ref. The GitHub link lives here, and only for a public ref.

import { Layout } from '../components/Layout'
import { Kids, Name, Rec } from '../components/parts'
import { note, recommend, when, type Ref, type Site } from '../model'
import { site } from '../site'

// Each picture is a button: gallery.js opens it full screen with the others. Without the script they stay as they are.
const Gallery = ({ r }: { r: Ref }) => (
  <div class="gallery">
    {r.shots.map((m, i) =>
      'src' in m ? (
        <button type="button" class="gitem" data-i={i} data-src={m.src} data-alt={m.alt} aria-label={`Open ${i + 1} of ${r.shots.length}: ${m.alt}`}>
          <img src={m.src} alt={m.alt} />
        </button>
      ) : 'embed' in m ? (
        // an interactive page, sealed: its script runs in a frame of its own, with no access to this site
        <figure class="gitem embed" data-i={i} data-embed={m.embed} data-alt={m.alt}>
          <iframe src={m.embed} title={m.alt} loading="lazy" sandbox="allow-scripts allow-popups" referrerpolicy="no-referrer"></iframe>
          <figcaption>
            {m.alt} · <a href={m.embed}>Open it on its own</a>
          </figcaption>
        </figure>
      ) : (
        <figure class="gitem video" data-i={i} data-youtube={m.youtube} data-alt={m.alt}>
          <iframe
            class="video"
            src={`https://www.youtube-nocookie.com/embed/${m.youtube}`}
            title={m.alt}
            loading="lazy"
            allow="encrypted-media; picture-in-picture"
            allowfullscreen
          ></iframe>
        </figure>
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
    head={r.shots.length > 0 ? <script src="/gallery.js" defer></script> : undefined}
  >
    <article id="ref" class="ref">
      {r.up && (
        <p class="crumb">
          In <Name r={r.up} />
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
