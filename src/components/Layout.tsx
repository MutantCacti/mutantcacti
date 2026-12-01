// Every page: head (title, description, canonical, social cards), the nav, the page, and the résumé sheet.
// /resume is the home page with the résumé already open over it; Close leaves the visitor on the site.

import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { site } from '../site'

type Props = {
  title: string
  description: string
  path: string
  home?: boolean // the wordmark is the page's h1 only on the home page
  sheet?: string // the résumé, as HTML, shown full screen over the page when Résumé is pressed
  open?: boolean // /resume: the same page, served with the résumé already open over it
  head?: Child
  children?: Child
}

const THEME = `try{var t=localStorage.getItem('mutantcacti-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

export const Layout = ({ title, description, path, home, sheet, open, head, children }: Props) => {
  const url = site.origin + path
  return (
    <>
      {raw('<!doctype html>')}
      <html lang="en-GB">
        <head>
          <meta charset="utf-8" />
          {/* the light/dark choice, if one was made, applied before the first paint so the page never flashes */}
          <script>{raw(THEME)}</script>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{title}</title>
          <meta name="description" content={description} />
          <link rel="canonical" href={url} />
          <meta property="og:type" content="website" />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description} />
          <meta property="og:url" content={url} />
          <link rel="icon" type="image/png" href="/art/favicon.png" />
          <link rel="preload" href="/fonts/atkinson.woff2" as="font" type="font/woff2" crossorigin="" />
          <link rel="stylesheet" href="/site.css" />
          {head}
        </head>
        <body>
          <div class="page">
            <nav aria-label="Site" id="nav">
              {home ? (
                <h1 class="brand">
                  <a href="/">
                    <span class="crest" aria-hidden="true">
                      <span class="emblem"></span>
                      <span class="eyes"></span>
                    </span>
                    mutantcacti
                  </a>
                </h1>
              ) : (
                <p class="brand">
                  <a href="/">
                    <span class="crest" aria-hidden="true">
                      <span class="emblem"></span>
                      <span class="eyes"></span>
                    </span>
                    mutantcacti
                  </a>
                </p>
              )}
              <a class="open" href="/resume">
                Résumé
              </a>
            </nav>
            {children}
            {/* out of the way at the foot of the page: switching light and dark is not something a visitor comes for */}
            <footer class="foot">
              <button class="theme" type="button" id="theme" hidden>
                Dark mode
              </button>
            </footer>
          </div>
          {sheet && (
            <dialog class="cv" id="cv" aria-labelledby="cv-name" {...(open ? { open: true } : {})}>
              {/* Close sits where Résumé was, so the same spot opens and closes; Download PDF is beside it, the same kind of link */}
              <form method="dialog" class="tools" id="tools">
                <a class="shut" href="/resume.pdf" download="Maxence-Morel-Dierckx-resume.pdf">
                  Download PDF
                </a>
                <button class="shut" id="shut">
                  Close
                </button>
              </form>
              {/* focus starts on the résumé itself, not on its first link, so opening it shows no focus ring */}
              <div class="sheet" tabindex={-1} autofocus>
                {raw(sheet)}
              </div>
            </dialog>
          )}
          <script src="/site.js" defer></script>
        </body>
      </html>
    </>
  )
}
