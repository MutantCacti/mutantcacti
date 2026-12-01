// The light/dark switch: follows the system until pressed; the choice is remembered (see the script in <head>).
const theme = document.getElementById('theme')
if (theme) {
  const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'
  const label = () => {
    theme.textContent = dark() ? 'Light mode' : 'Dark mode'
    theme.setAttribute('aria-label', dark() ? 'Switch to light mode' : 'Switch to dark mode')
  }
  theme.hidden = false
  label()
  theme.addEventListener('click', () => {
    const next = dark() ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('mutantcacti-theme', next)
    } catch (e) {}
    label()
  })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', label)
}

// The only script on public pages. Without it: the Résumé link goes to /resume, which is the home page served with
// the résumé already open, and Close (a dialog form) shuts it. With it: the résumé opens over whatever page you are
// on, Close and Download PDF sit where the Résumé link was, the address reads /resume while it is open, and Close or
// the back button returns you to the page underneath.
const link = document.querySelector('nav .open')
const cv = document.getElementById('cv')
const tools = document.getElementById('tools')
const shut = document.getElementById('shut')

if (link && cv && tools && shut && typeof cv.showModal === 'function') {
  // Close takes the Résumé link's exact place; Download PDF hangs off its left. Redone on resize and rotation.
  const place = () => {
    const r = link.getBoundingClientRect()
    tools.style.top = Math.max(r.top, 12) + 'px'
    tools.style.right = document.documentElement.clientWidth - r.right + 'px'
    shut.style.minWidth = r.width + 'px'
  }
  let under = null // the address of the page underneath, while the résumé is open over it
  const show = () => {
    place()
    if (!cv.open) cv.showModal()
  }
  link.addEventListener('click', (e) => {
    e.preventDefault()
    under = location.pathname + location.search + location.hash
    if (location.pathname !== '/resume') history.pushState({ cv: true }, '', '/resume')
    show()
  })
  cv.addEventListener('close', () => {
    if (location.pathname !== '/resume') return
    if (history.state && history.state.cv) history.back()
    else history.replaceState(null, '', under && under !== '/resume' ? under : '/')
  })
  addEventListener('popstate', () => {
    if (location.pathname === '/resume') show()
    else if (cv.open) cv.close()
  })
  addEventListener('resize', () => cv.open && place())
  // served already open (/resume): make it a proper full-screen dialog, focus inside, Escape to close
  // (removing the attribute, unlike close(), fires no close event, so the address stays /resume)
  if (cv.open) {
    cv.removeAttribute('open')
    show()
  }
}
