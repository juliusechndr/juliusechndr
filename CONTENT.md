# Editing the portfolio

This repo is both the GitHub profile README and the GitHub Pages site.

The site is a full-screen terminal workspace. There is no top navigation: the command palette is the navigation. Focus the composer at the bottom or press `/`, then type `overview`, `work`, `focus`, `toolkit`, `about`, `contact`, `github`, `copy`, `theme`, `intro`, or `clear`. There is intentionally no `help` command; the autofill list appears when the composer is focused.

## Boot intro

The landing page opens with a short ASCII `JC` boot sequence.

- It plays once per browser session, then gets out of the way.
- Replay it with the `intro` command or by adding `?intro=1` to the URL.
- It is skipped automatically for visitors who prefer reduced motion.
- The markup lives in `index.html` (`.intro`), the animation in `styles.css`, and the timing/skip logic in `script.js`.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Main terminal session |
| `styles.css` | Both themes and all layout |
| `script.js` | Command palette, pane scrolling, copy-email, reading progress |
| `work/case-study-template.html` | Duplicate this for each case study |
| `assets/` | Banners, favicons, social image, README previews, touch icon |
| `README.md` | GitHub profile README |

## Placeholders to replace

Search for `EDIT:` in `index.html` and `CONTENT` comments in `README.md`.

- [ ] Public email address — in the contact chapter link and the copy button's `data-copy-email`.
- [ ] Availability status — currently “open to work.”
- [ ] Work items — titles, summaries, tags, statuses, and links.
- [ ] About copy and toolkit items, if the details differ.
- [ ] Add LinkedIn and résumé rows to the contact chapter when available.
- [ ] Replace the README's “Selected work” table once the case studies exist.

## Adding a case study

1. Duplicate `work/case-study-template.html` and rename it, for example `work/systems-that-hold-up.html`.
2. Replace the title, description, document head, metadata, and every section.
3. Delete the `.notice` block and the `<meta name="robots" content="noindex, nofollow">` tag.
4. Add a link to the matching work item in `index.html`. For example, add this inside that item's `.work-item__meta`:
   ```html
   <a class="work-item__link" href="work/systems-that-hold-up.html">read case study →</a>
   ```
5. Add the new URL to `sitemap.xml`.
6. If you want a custom architecture diagram, edit the inline SVG inside the `<figure class="diagram-figure">`.

## Themes

The site follows the operating system preference:

- `prefers-color-scheme: light` → PowerShell blue.
- `prefers-color-scheme: dark` → green terminal.

The tokens live at the top of `styles.css`. Override a token in `:root` for PowerShell mode or in the dark `@media` block for terminal mode.

The README banner and preview screenshots are theme-aware too. They use `assets/banner-powershell.svg` / `assets/banner-terminal.svg` and `assets/portfolio-powershell.png` / `assets/portfolio-terminal.png` through `<picture>` elements.

## Assets

- `assets/og-image.png` is a 1200 × 630 screenshot of the dark terminal.
- `assets/portfolio-powershell.png` and `assets/portfolio-terminal.png` are 1200 × 630 screenshots used in the README.
- `assets/apple-touch-icon.png` is rendered from `assets/apple-touch-icon.svg` at 180 × 180.

Re-capture the screenshots after changing content so the README and social preview stay accurate. The README previews use the light and dark versions; the OG image uses the dark hero. When capturing with a fresh browser session, let the boot intro finish or set `sessionStorage.setItem('jcIntroSeen', '1')` before taking the screenshot.

## Local preview

From the repo root:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/`.

Test both themes with your browser's “Emulate CSS media feature prefers-color-scheme” setting, and check the layout at 360 px, 768 px, and 1440 px wide.
