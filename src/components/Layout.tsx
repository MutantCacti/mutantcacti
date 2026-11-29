// Every page: head (title, description, canonical, social cards), the nav, the page, and the résumé sheet.
// The résumé is a real page at /resume; on other pages the nav link opens the same text full screen instead.

import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { site } from '../site'
import { resume } from '../stores/resume'

type Props = {
  title: string
  description: string
  path: string
  home?: boolean // the wordmark is the page's h1 only on the home page
  sheet?: boolean // include the résumé sheet; false on /resume itself
  head?: Child
  children?: Child
}

const FONTS =
  'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;500;700&family=DM+Mono:wght@400;500&family=Outfit:wght@300&display=swap'

export const Layout = ({ title, description, path, home, sheet = true, head, children }: Props) => {
  const url = site.origin + path
  return (
    <>
      {raw('<!doctype html>')}
      <html lang="en-GB">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{title}</title>
          <meta name="description" content={description} />
          <link rel="canonical" href={url} />
          <meta property="og:type" content="website" />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description} />
          <meta property="og:url" content={url} />
          <link rel="icon" type="image/png" href="/art/favicon.png" />
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
          <link rel="stylesheet" href={FONTS} />
          <link rel="stylesheet" href="/site.css" />
          {head}
        </head>
        <body>
          <div class="page">
            <nav aria-label="Site" id="nav">
              {home ? (
                <h1 class="brand">
                  <a href="/">mutantcacti</a>
                </h1>
              ) : (
                <p class="brand">
                  <a href="/">mutantcacti</a>
                </p>
              )}
              <a class="open" href="/resume">
                Résumé
              </a>
            </nav>
            {children}
          </div>
          {sheet && (
            <dialog class="cv" id="cv" aria-labelledby="cv-name">
              <form method="dialog">
                <button class="shut" id="shut">
                  Close
                </button>
              </form>
              <div class="sheet">{raw(resume)}</div>
            </dialog>
          )}
          <script src="/site.js" defer></script>
        </body>
      </html>
    </>
  )
}
