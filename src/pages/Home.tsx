// The landing page: three cards, then the ordered list beside me, then everything else, newest first.

import { raw } from 'hono/html'
import { Layout } from '../components/Layout'
import { Row, Small, TopCard } from '../components/parts'
import type { Site } from '../model'
import { site } from '../site'

const Me = ({ bio }: { bio: string }) => {
  const fields: [string, string, string?][] = [
    ['Bio', bio, 'bio'],
    ['Age', site.age],
    ['Research interests', site.interests],
  ]
  return (
    <section class="me" aria-label="About">
      <a class="photo" id="about" href={site.about}>
        <picture>
          <source srcset="/img/me-dark.webp" media="(prefers-color-scheme: dark)" />
          <img src="/img/me-light.webp" alt={site.name} width="240" height="240" />
        </picture>
      </a>
      <dl id="me">
        <dt>Name</dt>
        <dd class="who">
          <a href={site.about}>{site.name}</a>
        </dd>
        {fields
          .filter(([, value]) => value)
          .map(([label, value, cls]) => (
            <>
              <dt>{label}</dt>
              <dd class={cls}>{value}</dd>
            </>
          ))}
        <dt>Email</dt>
        <dd class="sel">
          <a href={'mailto:' + site.email}>{site.email}</a>
        </dd>
        {site.links.length > 0 && (
          <>
            <dt>Links</dt>
            <dd class="links">
              {site.links.map(([text, url]) => (
                <a href={url}>{text}</a>
              ))}
            </dd>
          </>
        )}
      </dl>
    </section>
  )
}

// Tells search engines who the site is about.
const person = () =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: site.name,
    url: site.origin,
    email: 'mailto:' + site.email,
    affiliation: { '@type': 'CollegeOrUniversity', name: 'University of St Andrews' },
    sameAs: ['https://github.com/MutantCacti', 'https://www.linkedin.com/in/moreldierckxm/'],
  }).replace(/</g, '\\u003c')

export const Home = ({ s, cv, resume }: { s: Site; cv: string; resume?: boolean }) => (
  <Layout
    title={resume ? `Résumé · ${site.name}` : 'mutantcacti'}
    description={resume ? `The résumé of ${site.name}.` : site.description}
    path={resume ? '/resume' : '/'}
    home
    sheet={cv}
    open={resume}
    head={<script type="application/ld+json">{raw(person())}</script>}
  >
    <ul class="top" id="top" aria-label="Three projects">
      {s.top.map((r) => (
        <TopCard r={r} />
      ))}
    </ul>
    <div class="mid">
      <ul class="list" id="list" aria-label="More projects">
        {s.list.map((r) => (
          <Row r={r} />
        ))}
      </ul>
      <Me bio={s.bio} />
    </div>
    <section aria-labelledby="h-rest">
      <h2 class="label" id="h-rest">
        My projects
      </h2>
      <ul class="rest" id="rest">
        {s.rest.map((r) => (
          <Small r={r} />
        ))}
      </ul>
    </section>
  </Layout>
)
