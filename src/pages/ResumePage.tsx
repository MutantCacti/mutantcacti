// The résumé as its own page: indexable, shareable and printable. The nav link on other pages opens the same text.

import { raw } from 'hono/html'
import { Layout } from '../components/Layout'
import { site } from '../site'
import { resume } from '../stores/resume'

// On its own page the name is the page's heading.
const asPage = resume.replace('<h2 id="cv-name">Maxence Morel Dierckx</h2>', '<h1 id="cv-name">Maxence Morel Dierckx</h1>')

export const ResumePage = () => (
  <Layout title={`Résumé · ${site.name}`} description={`The résumé of ${site.name}.`} path="/resume" sheet={false}>
    <article class="cv cv-page">
      <div class="sheet">{raw(asPage)}</div>
    </article>
  </Layout>
)
