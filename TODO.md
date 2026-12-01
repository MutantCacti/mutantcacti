## Compression dictionaries for page HTML (22:00, 1 Dec 2026)

Shared-dictionary compression (Compression Dictionary Transport: `Use-As-Dictionary`, `Available-Dictionary`, the `dcb`/`dcz` encodings). Serve a dictionary built from the page shell (head, nav, résumé sheet, footer) and compress HTML against it. Pages are about 3.6 KB gzip today, so the saving is small; done because it was thought of. Check what Cloudflare passes through and what Chrome and Firefox actually advertise before building; keep plain gzip/brotli as the fallback, and add a test that both paths serve the same page.

## Quick things

- ~~Alt text box needs to be multi line~~ done
- ~~Placeholders should be used~~ done. e.g. "or paste a link (a YouTube video, or an image at https://…)" should be "Paste a link\nhttps://something.tld"
- ~~And "Upload a picture\nPNG, JPEG, WebP, GIF, AVIF, max. 10 MB\n<Browse>\n/home/mutant/Downloads/screen_2026-12-01-21:38:28.png\n<Upload /\\>"~~ done
- ~~Whereas, above in the form, it should be "Title\n<mutantcacti>|<Save title>|<tick|untick>---"~~ done
- ~~The picture is awful because removing the red is aweful, can you hue shift the picture to be purple or a kind of greek-french pale sky blue (rather than yellow in the light mode, making it too bright)~~ done: two tones, pale sky blue by day, lilac by night, from the original colours
- ![image-20261201214835144](/home/mutant/.config/Typora/typora-user-images/image-20261201214835144.png)
- ~~Text like "A website for sending things to yourself" should be aligned with the top of the screenshot where it exists, and further screenshots should run vertically, or on mobile under the date and title, as in "shelf\nSept 2026\nA website for sending things to yourself\n<media|media|...|...|media>" <--- with a fade and scrollable like the GalleryModal. Speaking of which, audit the GalleryModal. Has it changed?~~ done. GalleryModal had never been ported; it is now (public/gallery.js)
- ![image-20261201215200281](/home/mutant/.config/Typora/typora-user-images/image-20261201215200281.png)
- ~~Should be a clearer downwards progression here: "Media\nAlt text|\n<A screenshot of a website in development...>|<Save>|<Delete-->ConfirmModal>|<Up\nDown>\n<Upload a picture\n<<Browse...> No file selected>|<Paste a link"... you get the idea, the rest like I said above~~ done
- ~~I think the logo needs to be mipmapped~~ done (48, 96, 144 px)![image-20261201215555848](/home/mutant/.config/Typora/typora-user-images/image-20261201215555848.png)
- ~~In admin media list, the url items should still have their URL displayed where the screenshot usually does~~ done
- 

  

---



## CRT Rendering the MandelbrotCanvas

![A side by side comparison of the top of Princess Peach's blond, crowned head in a normal point-filtered pixel style and a CRT monitor emulation style](design/rpg_compare.png)

For the Music category card on Blog.

## Add an <Image/> MDX component for posts

## Make Audio stateful in Layout/NavBar so that navigating around the site keeps tracks playing.

## Find the original notebook with Video and get the more accurate date

## Implement lightweight data collection for A/B testing

Build a simple analytics/event system that can track user interactions for A/B experiments. First candidate: whether a back-to-category link on Blog:category pages (redundant with nav) improves navigation UX or just adds clutter. Needs: event logging, variant assignment, and a way to review results.

## Firefox mobile: Projects page freezes on scroll

IntersectionObserver and decoding="async" helped but didn't fully resolve. Firefox decodes images on the main thread during scroll. May need to downscale images for mobile or explore will-change/content-visibility once browser support improves.

## Chrome mobile: Blog canvas FPS drop on scroll

Minor frame drops when scrolling past Hilbert/Mandelbrot/Caustic category card canvases. Not severe but noticeable on high-refresh-rate devices.

## Scale properly to 500% zoom

## Add fr-fr ? translation

## Add comments to the blog

Making the backend should be taken seriously and paired with future ideas like A/B testing to ensure extensibility.

## Add upvotes to the blog

For example prompt at the bottom of the blog: "Did you like this post? Please give it a vote to help sort the blog better for other visitors."

## Full project pages

Content heavy addition--add full pages with description, reflection, technical details of projects in Projects.

## Add [Dragon Attack](https://scratch.mit.edu/projects/142487281) scratch post 

## Ask for feedback

- Should the back link on Blog:category be there?
- Should the Blog Canvasses have alt texts?
- Should gallery thumbnails use <button>s with `aria-current`, or a `role="listbox"` with `role="option"` buttons and `aria-selected`
- Is the screen reader pattern in GalleryModal accessible? How can it be better?
