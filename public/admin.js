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
    const flash = fresh.querySelector('.flash')
    const refused = flash && flash.dataset.refused === 'yes'
    // A refused save never loses writing: everything typed in this section goes back into the fresh one.
    if (refused) for (const el of section.querySelectorAll('textarea[name], input[name]:not([type=hidden]):not([type=file])')) {
      const twin = fresh.querySelector(`form[action="${el.form?.getAttribute('action')}"] [name="${el.name}"]`)
      if (twin) twin.value = el.value
    }
    section.replaceWith(fresh)
    window.scrollTo(window.scrollX, y)   // the browser's scroll anchoring can nudge the page as the section changes
    if (refused) {
      // select the part that was refused, so it can be changed straight away
      const field = fresh.querySelector(`form[action="${form.getAttribute('action')}"] textarea, form[action="${form.getAttribute('action')}"] input[name="value"]`)
      const [at, length] = (flash.dataset.mark || '').split('-').map(Number)
      if (field && length) {
        field.focus({ preventScroll: true })
        field.setSelectionRange(at, at + length)
      }
    } else {
      for (const el of section.querySelectorAll('textarea[name], input[name]')) forget(el)   // saved: the draft has done its job
      if (flash && !flash.hidden) setTimeout(() => (flash.hidden = true), 4000)
    }
    if (!refused) {
      if (where) fresh.querySelector(`form[action="${where[0]}"] [name="${where[1]}"]`)?.focus({ preventScroll: true })
      else fresh.querySelector(`form[action="${form.getAttribute('action')}"] button`)?.focus({ preventScroll: true })
    }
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

// Drafts: everything typed into a text box is kept in this browser as you type, and put back if the page is
// reloaded, closed or crashes before it is saved. A successful save clears the draft.
const draftKey = (el) => `mutantcacti-draft:${location.pathname}:${el.form?.getAttribute('action')}:${el.name}`
function forget(el) {
  try { localStorage.removeItem(draftKey(el)) } catch (e) {}
}
document.addEventListener('input', (e) => {
  const el = e.target
  if (!el.closest || !el.closest('.admin') || !el.name || el.type === 'file' || el.type === 'hidden') return
  try { localStorage.setItem(draftKey(el), el.value) } catch (e) {}
})
for (const el of document.querySelectorAll('.admin textarea[name], .admin input[name]:not([type=hidden]):not([type=file])')) {
  let draft = null
  try { draft = localStorage.getItem(draftKey(el)) } catch (e) {}
  if (draft === null || draft === el.value) continue
  el.value = draft
  const flash = el.closest('section.field')?.querySelector('.flash')
  if (flash) {
    flash.textContent = 'Unsaved writing from before was put back in the box. Save it, or clear it.'
    flash.hidden = false
  }
}
