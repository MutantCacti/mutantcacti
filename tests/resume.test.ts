// node --test tests/   (run by `uv run mc-test unit`)
// The résumé comes from a Google Doc that holds my email, phone number and home address. None of them may
// survive into what the Worker renders, caches or shows. The numbers and addresses below are made up.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { clean, findPrivate, private_, render } from '../src/stores/resume-parse.ts'

const DOC = `# **Ada Example**

\`ada.example@mail.co.uk • +44 7700 900123 • 1 High Street, Edinburgh EH1 1AA\`
[\`example.com\`](http://example.com) \`• github.com/ada • linkedin.com/in/ada\`

Research interests: things.

# \`RESEARCH\`

**Research Intern, Somewhere**\t\`FEBRUARY 2026 - PRESENT\`
Designed a model-free orientation pipeline that cut power ~1,500 times (269 to 0.18 µW), 100% on 10+ seeds.

Call 07700 900 456 or (0131) 496-0000, or write to someone@example.org, or 0044 20 7946 0958.

**Treasurer, St Andrews Baking Society**\t\`AUGUST 2025 – PRESENT\`
Recovered £800 for a society of 100+ members, 16-18 years old, 41/45, STM32U, 6-bit parity, 11-bit MUX.

**Languages:**\tEnglish (native), French (native).
`

const SECRETS = ['ada.example@mail.co.uk', '7700 900123', 'EH1 1AA', 'High Street', '900 456', '496-0000', 'someone@example.org', '7946 0958']

test('clean drops every line holding an email, phone number or postcode', () => {
  const out = clean(DOC)
  for (const s of SECRETS) assert.ok(!out.includes(s), `${s} survived clean`)
  assert.ok(!private_(out))
})

test('render shows none of them either, as text or inside a link', () => {
  for (const html of [render(DOC), render(DOC, { page: true })]) {
    for (const s of SECRETS) assert.ok(!html.includes(s), `${s} survived render`)
    assert.ok(!/mailto:|tel:/.test(html))
  }
})

test('ordinary numbers are kept: dates, money, power, scores, chip names', () => {
  const html = render(DOC)
  for (const s of ['FEBRUARY 2026 - PRESENT', '0.18 µW', '~1,500', '£800', '100+', '16-18', '41/45', 'STM32U', '11-bit MUX', '10+ seeds'])
    assert.ok(html.includes(s), `${s} was lost`)
})

test('render keeps the shape: name, contact links, sections, entries with dates, site links', () => {
  const html = render(DOC)
  assert.match(html, /<h2 id="cv-name">Ada Example<\/h2>/)
  assert.match(render(DOC, { page: true }), /<h1 id="cv-name">Ada Example<\/h1>/)
  assert.match(html, /<p class="contact"><a href="https:\/\/example.com">example.com<\/a> • <a href="https:\/\/github.com\/ada">/)
  assert.match(html, /<h3>RESEARCH<\/h3>/)
  assert.match(html, /<div class="job"><b>Research Intern, Somewhere<\/b><span>FEBRUARY 2026 - PRESENT<\/span><\/div>/)
  assert.match(html, /<a href="\/rotateai-pipelines">a model-free orientation pipeline<\/a>/)
  assert.match(html, /<p class="lead">Research interests/)
  // a bold label and a tab without a date is a paragraph, not an entry (it would not wrap on a phone)
  assert.match(html, /<p><b>Languages:<\/b>\s+English \(native\), French \(native\)\.<\/p>/)
})

test('the check recognises each kind on its own', () => {
  for (const s of ['+44 7700 900123', '07700 900 456', '(0131) 496-0000', '0044 20 7946 0958', '7700900123',
    '(65) 9123 4567', '9123 4567', 'a.b@c.io', 'someone@example.org', 'EH1 1AA', 'KY16 9ZZ', 'SW1A 1AA',
    '12 North Street, St Andrews, Fife', '158 Lamond Drive'])
    assert.ok(private_(s), `${s} was not recognised`)
})

test('and lets ordinary writing through: dates, times, links, ranges, measurements', () => {
  for (const s of ['updated 2026-11-30 12:00', 'https://example.com/1234567890123', 'SEPTEMBER 2025 – PRESENT', '2025-2026',
    '269 to 0.18 µW', '~1,500 times', '41/45 IB', 'STM32U microcontrollers', '100% on 10+ seeds', '6-bit parity and 11-bit MUX',
    '£170 sponsored prize pool', 'aged 16-18', 'icpc-2026', 'St Andrews Game Jam',
    'the 3 Step Way to evolve', 'a 2 Input Close gate', 'g1400 2nd run', 'in 4 Main Park scenes', 'xor6 1st try'])
    assert.ok(!private_(s), `${s} was taken for private`)
})

test('links other than web links and site links show as plain text', () => {
  const html = render('# Name\n\n[click](javascript:alert(1)) [data](data:text/html,x) [ok](https://example.com) [here](/shelf)')
  assert.ok(!/javascript:|data:/.test(html))
  assert.match(html, /<a href="https:\/\/example.com">ok<\/a>/)
  assert.match(html, /<a href="\/shelf">here<\/a>/)
})

test('the copy of the résumé kept in the repository holds no email, phone number or postcode', () => {
  const md = fs.readFileSync(new URL('../src/stores/resume-fixture.md', import.meta.url), 'utf8')
  assert.ok(!private_(md))
  assert.equal(clean(md), md)
})

test('findPrivate says what it found and exactly where, so the editor can select it', () => {
  const text = 'My notes. Reach me on +44 7700 900123 any time.'
  const f = findPrivate(text)
  assert.equal(f?.kind, 'a phone number')
  assert.equal(text.slice(f!.at, f!.at + f!.length).trim(), '+44 7700 900123')
  const dated = 'Updated 2026-11-30 12:00, then 07700 900456.'
  const g = findPrivate(dated)
  assert.equal(dated.slice(g!.at, g!.at + g!.length).trim(), '07700 900456')
})
