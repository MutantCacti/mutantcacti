// The only script on the site. Without it the Résumé link simply opens /resume.
// With it, the link opens the same text full screen, and Close sits exactly where Résumé was,
// so the same tap or click opens and closes it.
const open = document.querySelector('nav .open')
const cv = document.getElementById('cv')
const shut = document.getElementById('shut')
if (open && cv && shut && typeof cv.showModal === 'function') {
  open.addEventListener('click', (e) => {
    e.preventDefault()
    const r = open.getBoundingClientRect()
    shut.style.top = r.top + 'px'
    shut.style.left = r.left + 'px'
    shut.style.right = 'auto'
    shut.style.minWidth = r.width + 'px'
    cv.showModal()
  })
}
