// Turns the résumé's Google Doc (exported as Markdown) into the HTML the site shows.
// No email address, phone number, postcode or street address ever leaves this file: a line holding one is dropped whole,
// before anything is rendered, cached or shown, and the result is checked again at the end.
// Plain TypeScript with no imports, so tests can run it directly with `node --test`.

export const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/
// Phone numbers, in the shapes they are written in (examples are in tests/resume.test.ts, not here, so this
// file never holds anything that looks like one):
//  a + or a leading 0 and eight or more digits, with spaces, dots, dashes or brackets between;
//  a bracketed country or area code and then the number;
//  two groups of four digits, unless both are years (a range of years);
//  ten or more digits in a row with spaces, dots or dashes between.
export const PHONE = new RegExp(
  [
    String.raw`(?:\+|(?<![\d.,])0)(?:[\s().-]*\d){8,}`,
    String.raw`\(\d{1,5}\)\s*\d{3,4}[\s.-]?\d{3,4}`,
    String.raw`(?<![\d.,:/-])(?!(?:19|20)\d\d[\s.-](?:19|20)\d\d)\d{4}[\s.-]\d{4}(?![\d.,:/-])`,
    String.raw`(?<!\d)(?:\d[\s.-]?){10,}`,
  ].join('|'),
)
// A UK postcode, in capitals as they are written (lower case matched too much ordinary writing).
export const POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/
// A street address: a house number, one to three capitalised words, and a word that only names a street
// (not Way, Close, Park, Court and the like, which ordinary sentences use).
export const ADDRESS =
  /\b\d{1,4}[A-Za-z]?,?\s+(?:[A-Z][a-z'’]+\s+){1,3}(?:Street|Road|Drive|Avenue|Lane|Crescent|Wynd)\b/

// Dates and times ("2026-11-30 12:00") and web addresses are not phone numbers, so they are set aside first.
const NOT_PHONES = /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?\b|https?:\/\/\S+/g

/** The first email address, phone number, postcode or street address in the text: what it looks like and where. */
export function findPrivate(text: string): { kind: string; at: number; length: number } | null {
  const masked = text.replace(NOT_PHONES, (m) => ' '.repeat(m.length))   // same length, so positions still match
  const hits = [
    ['an email address', EMAIL.exec(text)],
    ['a phone number', PHONE.exec(masked)],
    ['a postcode', POSTCODE.exec(text)],
    ['a street address', ADDRESS.exec(text)],
  ] as const
  for (const [kind, m] of hits) if (m) return { kind, at: m.index, length: m[0].length }
  return null
}

export const private_ = (text: string) => findPrivate(text) !== null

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
// only web links and links within this site; anything else (javascript:, data:, mailto:) shows as plain text
const safe = (url: string) => /^(https?:\/\/|\/(?!\/))/i.test(url)

function inline(source: string): string {
  const links: string[] = []
  let s = source.replace(/`/g, '')
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
    links.push(safe(url) ? `<a href="${escape(secure(url))}">${escape(unescapeMd(label))}</a>` : escape(unescapeMd(label)))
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
  let html = out.join('\n')
  for (const [phrase, href] of LINKS) {
    const at = html.indexOf(escape(phrase))
    if (at >= 0) html = html.slice(0, at) + `<a href="${href}">${escape(phrase)}</a>` + html.slice(at + escape(phrase).length)
  }
  if (private_(html.replace(/<[^>]+>/g, ' '))) throw new Error('the résumé still holds an email address, phone number or postcode')
  return html
}
