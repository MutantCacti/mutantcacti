// Turns the résumé's Google Doc (exported as Markdown) into the HTML the site shows.
// No email address, phone number or postcode ever leaves this file: a line holding one is dropped whole,
// before anything is rendered, cached or shown, and the result is checked again at the end.
// Plain TypeScript with no imports, so tests can run it directly with `node --test`.

export const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/
// A + or a leading 0 followed by eight or more digits, or ten digits in a row, with spaces, dots, dashes or brackets between.
export const PHONE = /(?:\+|(?<![\d.,])0)(?:[\s().-]*\d){8,}|(?<!\d)(?:\d[\s.-]?){10,}/
// A UK postcode, which only appears beside a home address.
export const POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/

export const private_ = (text: string) => EMAIL.test(text) || PHONE.test(text) || POSTCODE.test(text)

// Phrases in the résumé that become links to their project's page on this site.
export const LINKS: [string, string][] = [
  ['a model-free orientation pipeline', '/rotateai-pipelines'],
  ['Python whale tag simulator', '/rotateai-simulator'],
  ['“Evolutionary Topology Search in Stateful Logic Gate Networks,”', '/nand-evolver'],
  ['a web app automating nightly roll call', '/roll-call'],
  ['Volunteer Code Society', '/standrewsvcs'],
  ['Mitespotter', '/mitespotter-api'],
  ['Koolskools', '/koolskools-website'],
  ['St Andrews Game Jam', '/gamejam'],
]

/** Every line that holds an email address, a phone number or a postcode, removed. */
export function clean(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => !private_(line))
    .join('\n')
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const unescapeMd = (s: string) => s.replace(/\\([\\`*_{}[\]()#+\-.!~>|])/g, '$1')
const secure = (url: string) => url.replace(/^http:\/\//, 'https://')

function inline(source: string): string {
  const links: string[] = []
  let s = source.replace(/`/g, '')
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
    links.push(`<a href="${escape(secure(url))}">${escape(unescapeMd(label))}</a>`)
    return `\u0000${links.length - 1}\u0000`
  })
  s = escape(unescapeMd(s))
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  // the doc links only its first address; the others are written out bare
  s = s.replace(/(?<![\w/.])((?:github|linkedin)\.com\/[\w/-]+)/g, '<a href="https://$1">$1</a>')
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => links[Number(i)])
}

/** The cleaned Markdown as HTML: name, contact links, sections, entries with dates, paragraphs. */
export function render(markdown: string, opts: { page?: boolean } = {}): string {
  const out: string[] = []
  let seenName = false
  let seenSection = false
  for (const raw of clean(markdown).split('\n')) {
    const line = raw.replace(/\s+$/, '')
    if (!line.trim()) continue
    const heading = line.match(/^#{1,6}\s+(.*)$/)
    if (heading) {
      const text = inline(heading[1].replace(/\*\*/g, ''))
      if (!seenName) {
        const tag = opts.page ? 'h1' : 'h2'
        out.push(`<${tag} id="cv-name">${text}</${tag}>`)
        seenName = true
      } else {
        out.push(`<h3>${text}</h3>`)
        seenSection = true
      }
      continue
    }
    // an entry is a bold title, a tab, then a date ("JUNE 2027", "SEPTEMBER 2025 – PRESENT")
    const entry = line.match(/^\*\*(.+?)\*\*\s*\t\s*(.+)$/)
    if (entry && /\b(?:19|20)\d{2}\b|PRESENT/i.test(entry[2])) {
      out.push(`<div class="job"><b>${inline(entry[1])}</b><span>${inline(entry[2])}</span></div>`)
      continue
    }
    const cls = !seenSection && line.includes('•') ? ' class="contact"' : /^Research interests/.test(line) ? ' class="lead"' : ''
    out.push(`<p${cls}>${inline(line)}</p>`)
  }
  // A clear way to keep a copy, beside the name. It is not part of the printed PDF (hidden there by site.css).
  out.unshift('<p class="get"><a class="download" href="/resume.pdf" download="Maxence-Morel-Dierckx-resume.pdf">Download PDF</a></p>')
  let html = out.join('\n')
  for (const [phrase, href] of LINKS) {
    const at = html.indexOf(escape(phrase))
    if (at >= 0) html = html.slice(0, at) + `<a href="${href}">${escape(phrase)}</a>` + html.slice(at + escape(phrase).length)
  }
  if (private_(html.replace(/<[^>]+>/g, ' '))) throw new Error('the résumé still holds an email address, phone number or postcode')
  return html
}
