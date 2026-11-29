// The résumé as its own page: indexable, shareable and printable. The nav link on other pages opens the same text.

import { raw } from 'hono/html'
import { Layout } from '../components/Layout'
import { site } from '../site'

export const ResumePage = ({ html }: { html: string }) => (
  <Layout title={`Résumé · ${site.name}`} description={`The résumé of ${site.name}.`} path="/resume">
    <article class="cv cv-page">
      <div class="sheet">{raw(html)}</div>
    </article>
  </Layout>
)
