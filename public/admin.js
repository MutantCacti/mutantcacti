// /admin only. Saves without leaving the page: each form is sent in the background, and only its own section is
// replaced by the fresh one from the server, with the note beside the buttons. Nothing scrolls, and the cursor
// stays where it was. Without this script the forms still work, coming back to the same section.
// A small yes-or-no box for actions that cannot be undone (Delete). Resolves true only for the named button.
function confirmBox(question, yes) {
  const box = document.createElement('dialog')
  box.className = 'confirm'
  box.innerHTML = '<form method="dialog"><p></p><div class="line"><button value="no" autofocus>Keep it</button><button value="yes" class="danger"></button></div></form>'
  box.querySelector('p').textContent = question
  box.querySelector('[value="yes"]').textContent = yes
  document.body.append(box)
  return new Promise((done) => {
    box.addEventListener('close', () => {
      done(box.returnValue === 'yes')
      box.remove()
    })
    box.showModal()
  })
}

document.addEventListener('submit', async (e) => {
  const form = e.target
  const section = form.closest('section.field')
  if (!section || !window.fetch) return
  e.preventDefault()
  const button = e.submitter
  if (button && button.dataset.confirm && !(await confirmBox(button.dataset.confirm, button.textContent.trim()))) return
  if (button) button.disabled = true
  const focused = document.activeElement
  const where = focused && focused.name ? [focused.closest('form')?.getAttribute('action'), focused.name] : null
  try {
    const res = await fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin' })
    const fresh = new DOMParser().parseFromString(await res.text(), 'text/html').getElementById(section.id)
    if (!res.ok || !fresh) throw new Error(`the server answered ${res.status}`)
    const y = window.scrollY
    section.replaceWith(fresh)
    window.scrollTo(window.scrollX, y)   // the browser's scroll anchoring can nudge the page as the section changes
    const flash = fresh.querySelector('.flash')
    if (flash && !flash.hidden) setTimeout(() => (flash.hidden = true), 4000)
    if (where) fresh.querySelector(`form[action="${where[0]}"] [name="${where[1]}"]`)?.focus({ preventScroll: true })
    else fresh.querySelector(`form[action="${form.getAttribute('action')}"] button`)?.focus({ preventScroll: true })
    document.body.dataset.saves = String(Number(document.body.dataset.saves || 0) + 1)   // tests wait on this
  } catch (err) {
    if (button) button.disabled = false
    const flash = section.querySelector('.flash')
    if (flash) {
      flash.textContent = `Not saved: ${err.message}. Try again.`
      flash.hidden = false
    }
    document.body.dataset.saves = String(Number(document.body.dataset.saves || 0) + 1)
  }
})
