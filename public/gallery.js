// Project pages: press a picture to see the gallery full screen. A plain-script port of the old site's GalleryModal:
// arrow keys, the wheel, the buttons or a sideways swipe move between pictures; a swipe up or down, Escape, Close
// or a press outside the picture closes it; the thumbnail strip keeps the current picture centred (down the side
// on a wide screen, along the bottom on a phone). Without this script the pictures simply stay on the page.
const items = [...document.querySelectorAll('.gallery [data-i]')]
if (items.length && typeof HTMLDialogElement === 'function') {
  const title = document.querySelector('#ref h1')?.textContent ?? 'Gallery'
  const box = document.createElement('dialog')
  box.className = 'viewer'
  box.setAttribute('aria-label', `${title} gallery, ${items.length} ${items.length === 1 ? 'item' : 'items'}`)
  box.innerHTML = `
    <button class="vclose" type="button">Close</button>
    <p class="vcount" aria-live="polite"></p>
    <div class="vstage"></div>
    <p class="vcaption"></p>
    <div class="vnav">
      <button class="vprev" type="button" aria-label="Previous">←</button>
      <button class="vnext" type="button" aria-label="Next">→</button>
    </div>
    <div class="vstrip" role="list"></div>`
  document.body.append(box)
  const stage = box.querySelector('.vstage')
  const strip = box.querySelector('.vstrip')
  const caption = box.querySelector('.vcaption')
  const count = box.querySelector('.vcount')
  let index = 0
  let opener = null

  const thumbs = items.map((el, i) => {
    const t = document.createElement('button')
    t.type = 'button'
    t.className = 'vthumb'
    t.setAttribute('role', 'listitem')
    t.setAttribute('aria-label', `Show ${i + 1} of ${items.length}: ${el.dataset.alt}`)
    const img = document.createElement('img')
    img.src = el.dataset.youtube ? `https://i.ytimg.com/vi/${el.dataset.youtube}/mqdefault.jpg` : el.dataset.src
    img.alt = ''
    img.loading = 'lazy'
    t.append(img)
    if (el.dataset.youtube) t.classList.add('video')
    t.addEventListener('click', () => show(i, i > index ? 1 : -1))
    strip.append(t)
    return t
  })

  function show(i, dir = 1) {
    index = (i + items.length) % items.length
    const el = items[index]
    stage.replaceChildren()
    if (el.dataset.youtube) {
      const f = document.createElement('iframe')
      f.src = `https://www.youtube-nocookie.com/embed/${el.dataset.youtube}?rel=0`
      f.title = el.dataset.alt
      f.allow = 'encrypted-media; picture-in-picture; fullscreen'
      f.allowFullscreen = true
      stage.append(f)
    } else {
      const img = document.createElement('img')
      img.src = el.dataset.src
      img.alt = el.dataset.alt
      img.className = dir > 0 ? 'slide-next' : 'slide-prev'
      stage.append(img)
    }
    caption.textContent = el.dataset.alt
    count.textContent = `${index + 1} of ${items.length}`
    thumbs.forEach((t, j) => t.setAttribute('aria-current', j === index ? 'true' : 'false'))
    const t = thumbs[index]
    const wide = getComputedStyle(strip).flexDirection === 'column'
    strip.scrollTo(
      wide
        ? { top: t.offsetTop + t.offsetHeight / 2 - strip.clientHeight / 2, behavior: 'smooth' }
        : { left: t.offsetLeft + t.offsetWidth / 2 - strip.clientWidth / 2, behavior: 'smooth' },
    )
  }
  const step = (d) => show(index + d, d)

  items.forEach((el, i) =>
    el.addEventListener('click', (e) => {
      e.preventDefault()
      opener = el
      box.showModal()
      show(i)
      box.querySelector('.vclose').focus()
    }),
  )
  box.querySelector('.vclose').addEventListener('click', () => box.close())
  box.querySelector('.vprev').addEventListener('click', () => step(-1))
  box.querySelector('.vnext').addEventListener('click', () => step(1))
  box.addEventListener('close', () => {
    stage.replaceChildren() // stops a playing video
    opener?.focus()
  })
  // a press on the dark surround (not on the picture or the controls) closes it
  box.addEventListener('click', (e) => {
    if (e.target === box || e.target === stage) box.close()
  })
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') (e.preventDefault(), step(1))
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') (e.preventDefault(), step(-1))
  })
  let wheelAt = 0
  box.addEventListener(
    'wheel',
    (e) => {
      if (strip.contains(e.target) || Date.now() - wheelAt < 250 || Math.abs(e.deltaY) < 4) return
      wheelAt = Date.now()
      step(Math.sign(e.deltaY))
    },
    { passive: true },
  )
  let start = null
  box.addEventListener('touchstart', (e) => {
    start = strip.contains(e.target) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }, { passive: true })
  box.addEventListener('touchend', (e) => {
    if (!start) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    start = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 50) return
    if (Math.abs(dy) > Math.abs(dx)) box.close()
    else step(dx < 0 ? 1 : -1)
  })
}
