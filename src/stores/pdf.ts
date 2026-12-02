// The résumé as a PDF, printed by Cloudflare's Browser Rendering from the same cleaned HTML the page shows,
// so it carries no email, phone number or address either. Cached for an hour, keyed by the résumé's text.

import puppeteer from '@cloudflare/puppeteer'

const TTL = 3600

async function hash(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

// A page of its own for printing: the site's styles, light colours, nothing but the sheet.
const printable = (origin: string, html: string) => `<!doctype html>
<html lang="en-GB" data-theme="light"><head><meta charset="utf-8"><base href="${origin}/">
<link rel="stylesheet" href="/site.css"><title>Résumé</title></head>
<body class="print"><article class="cv cv-page"><div class="sheet">${html}</div></article></body></html>`

export async function resumePdf(
  env: { BROWSER: Fetcher },
  origin: string,
  html: string,
  ctx?: { waitUntil(p: Promise<unknown>): void },
): Promise<ArrayBuffer> {
  const key = new Request(`https://mutantcacti.com/_cache/resume.pdf?${await hash(html)}`)
  const cache = (caches as unknown as { default: Cache }).default
  const hit = await cache.match(key)
  if (hit) return hit.arrayBuffer()
  const browser = await puppeteer.launch(env.BROWSER as never)
  try {
    const page = await browser.newPage()
    await page.setContent(printable(origin, html), { waitUntil: 'load' })
    await page.evaluate("document.fonts.ready.then(() => true)")   // the PDF waits for the site's own fonts
    const pdf = await page.pdf({ format: 'A4', printBackground: true, margin: { top: '16mm', bottom: '16mm', left: '16mm', right: '16mm' } })
    const body = pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength) as ArrayBuffer
    const put = cache.put(key, new Response(body, { headers: { 'content-type': 'application/pdf', 'cache-control': `max-age=${TTL}` } }))
    if (ctx) ctx.waitUntil(put)
    else await put
    return body
  } finally {
    await browser.close()
  }
}
