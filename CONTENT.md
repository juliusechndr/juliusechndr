# Editing the portfolio

The site is content-driven. **`content.json`** is the source of truth, and the published page renders it. Owner edit mode writes that file through the GitHub API; the JSON remains the manual fallback.

**Only the owner can change it.** Edit mode verifies that a GitHub token belongs to **juliusechndr**, and commits require write access to this repo. Visitors can read the site and `content.json`, but they cannot save changes.

## Owner edit mode

Open and bookmark:

**https://juliusechndr.github.io/juliusechndr/index.html?edit=1**

The old `/admin.html` URL redirects here. There is no separate admin panel.

### One-time token setup

1. Open [GitHub → fine-grained personal access tokens](https://github.com/settings/personal-access-tokens/new).
2. Repository access: **Only select repositories** → `juliusechndr/juliusechndr`.
3. Permissions: **Contents — Read and write**; Metadata — Read-only.
4. Set a short expiry, generate the token, and copy it.

Paste the token into the owner gate and click **verify & open**. The page calls GitHub's `/user` endpoint and only accepts a token belonging to `juliusechndr`.

### Editing in place

The page is a uniform **module** stack. Every section has the same shape: an `id`, `title`, optional `lede`, `hidden` flag, and a `blocks` array.

- A **draggable editor dock** groups the controls by module. Drag it by its `::` header, collapse it with `–`, or reopen it after collapsing.
- **+ section** adds a module. Modules can be reordered with `↑` / `↓`, hidden/shown, duplicated with `copy`, or removed with confirmation. A module can hold any block below.
- **+ block** adds content to any module. The same block palette is available everywhere.
- Dragging a module by its heading `::` grip reorders the whole page. Dragging a block by its `::` grip reorders it inside its module.
- Click any text to edit it inline. The dock is the control surface; the fields stay on the page.
- Use the dock's **save**, **discard**, and **exit** controls, or `Ctrl/Cmd+S`, to commit. The intro is skipped in edit mode.

### Blocks

Content blocks:

- paragraph
- heading
- bullets
- image
- video
- audio
- link card
- quote
- callout
- divider
- note
- link line

Portfolio blocks:

- **workList** — project cards, categories, tags, status, repository links, case studies, covers.
- **focusList** — canonical category labels and focus items. Labels from every focusList block populate project category dropdowns.
- **toolkitList** — grouped language/tool rows.
- **contactCard** — email, GitHub, status, and extra links. The circle-copy control still works.
- **principles** — the one-line principles list.

Because these are blocks, they can live in any section. A section could contain a work list, a paragraph, a video, and a contact card at the same time. A page can contain more than one work list or focus list.

### Media

- **Image:** paste an image URL or choose a file. Uploaded images are committed to **`assets/media/`** through the same GitHub token and use a unique filename. Images are limited to 8 MB and PNG/JPG/GIF/WebP/SVG/AVIF.
- **Video:** YouTube, Instagram, TikTok, Vimeo, or a direct video URL. YouTube uses its thumbnail; Instagram uses the public image endpoint; TikTok uses TikTok oEmbed; a generic noembed lookup is the fallback. If lookup fails, paste a thumbnail URL manually.
- **Audio:** a direct audio file URL or a Spotify link.
- **Link:** a title, optional description and thumbnail, and an optional caption.
- Video posters show the thumbnail only. The provider iframe is created after the visitor clicks play. YouTube uses `youtube-nocookie.com`.
- URLs are validated. Arbitrary iframe HTML is never accepted.

Saving writes **`content.json`**. Uploading an image creates a separate **`assets/media/`** commit at the moment you insert it. If you discard a draft after uploading, the unused image remains in the repo until you delete it.

### README is separate

- **`README.md` is only the display for your GitHub profile.** The portfolio editor never reads or writes it.
- Edit the README directly on GitHub. It is not part of the site UI.
- Site content is `content.json` plus any images under `assets/media/`.
- The Pages build excludes `README.md`, `CONTENT.md`, and `content.json`; the first two stay on `main` for GitHub, and the content file is inlined into the generated site.

### Security notes

- The token is stored in **`sessionStorage`** for that browser tab only; it is cleared when you sign out or close the tab.
- The token is sent only to `api.github.com`. It is never written to the repo or sent to any other server.
- Thumbnail lookup sends the **public media URL** (not the token) to the relevant platform oEmbed endpoint or `noembed.com` fallback. If you do not want that request, paste a thumbnail URL manually.
- Use a private device. Create a new token if it expires or is exposed, and revoke the old one in GitHub settings.
- Edit mode is the public page with `?edit=1`; the owner token check protects writes.

### Content protection

- Portfolio text uses `user-select: none`, and `content-guard.js` blocks copy, cut, context menu, drag, and selection inside the content pane. Owner edit mode (`?edit=1`), form fields, and the composer stay usable.
- `robots.txt` opts out of known AI crawlers, and pages include `noai`/`noimageai` robots meta values. These are requests, not enforcement.
- The Pages build excludes `content.json` and inlines its content directly into the two content-bearing HTML pages.
- Client-side protection cannot make public content uncopyable. View-source, DevTools, `curl`, screenshots, and OCR bypass it. `content.json` is still present in the public GitHub repo, and the inlined content is still readable in the live HTML. For real protection, move the content source to a private repo and publish only a generated public subset, or put the site behind authentication.

## Quick edit links

- [Edit content.json](https://github.com/juliusechndr/juliusechndr/edit/main/content.json)
- [Edit README.md on GitHub](https://github.com/juliusechndr/juliusechndr/edit/main/README.md) — GitHub profile only, not site content

## How publishing works

1. You save from edit mode, edit `content.json` on `main`, or insert an image.
2. The **Deploy site** GitHub Actions workflow first runs `scripts/check-site.js` (JSON and local-link checks) and then `scripts/build-pages.js`. It builds `_site`, validates and inlines `content.json` into the content-bearing HTML pages, and excludes `content.json`, `README.md`, `CONTENT.md`, and tooling.
3. The workflow deploys the `_site` artifact to GitHub Pages.
4. The live site updates in roughly 1–2 minutes.

Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. There is no `pages` branch and no branch mirror.

## Navigation and commands

- The left rail lists sections from `content.json` on desktop. Below 900 px it becomes a drawer opened by the **sections** button in the status bar.
- The rail highlights the section currently in view and links to `#section` anchors. Case-study pages list back/overview/contact plus the generated contents.
- The old inline command bar is hidden. Press `/` or `Ctrl+K`, or click **`/ commands`** at the bottom of the rail, to open the floating command palette.
- Commands are global actions only: `help`, `theme`, `season`, `copy`, `github`, `intro`, and `clear`; `back` also appears on case-study and 404 pages. Sections are navigated from the rail, not typed as commands.
- `Esc` or the backdrop closes the palette; `Esc` also closes the mobile drawer.

## What lives where

| File | Purpose |
| --- | --- |
| `content.json` | Source content — modules and blocks; not deployed directly, inlined at build time |
| `index.html` | Terminal shell; modules are rendered into it; `?edit=1` opens owner edit mode |
| `edit.js` | In-place module/block editing, dock, media, token gate, and GitHub save; loaded only in `?edit=1` |
| `edit.css` | Edit-mode affordances, dock, block tools, media menu, and popover; loaded only in `?edit=1` |
| `edit-loader.js` | Loads the edit stylesheet and editor only when `?edit=1` |
| `styles.css` | Both themes, layout, media blocks, intro canvas, seasonal decoration, and copy protection |
| `script.js` | Content renderer, navigation rail, module/block rendering, command palette, theme controls, intro, case studies |
| `content-model.js` | Shared content normalization/migration and module paths |
| `media.js` | Shared media URL parsing and relative-path resolution |
| `intro-canvas.js` | Glyph-resolve ASCII intro animation |
| `seasonal.js` | Date-window seasonal decoration, pixel-art sprites, frame, greeting pop-up, and season controls |
| `content-guard.js` | Copy/selection deterrence and dynamic copyright year |
| `scripts/build-pages.js` | Builds `_site`, inlines content, and excludes source files from the deploy |
| `scripts/check-site.js` | CI link and `content.json` validation |
| `.github/workflows/pages.yml` | GitHub Actions Pages build and deploy |
| `work/case-study.html` | One reusable case-study page, rendered by `?slug=` |
| `work/case-study-template.html` | Optional custom HTML template for advanced layouts |
| `admin.html` | Legacy redirect to `index.html?edit=1` |
| `assets/` | Banners, favicons, social image |
| `assets/media/` | Images uploaded through edit mode |
| `LICENSE` | All-rights-reserved copyright notice |
| `README.md` | GitHub profile README — stays on `main`, excluded from the Pages build |
| `CONTENT.md` | This guide — stays on `main`, excluded from the Pages build |
| `_site/` | Generated Pages artifact — ignored by git |

## content.json schema

Top level:

```json
{
  "schemaVersion": 2,
  "profile": { "...": "..." },
  "notes": { "response": "...", "end": "..." },
  "modules": []
}
```

`notes.response` is the note under the terminal response; `notes.end` is the end-of-session line. The old per-section note is now a `note` block inside its module.

Every module has the same shape:

```json
{
  "id": "field-notes",
  "title": "Field notes",
  "lede": "Short experiments and media.",
  "hidden": false,
  "blocks": []
}
```

### General blocks

```json
[
  { "type": "paragraph", "text": "..." },
  { "type": "heading", "text": "..." },
  { "type": "bullets", "items": ["...", "..."] },
  { "type": "image", "src": "assets/media/example.png", "alt": "...", "caption": "..." },
  {
    "type": "video",
    "url": "https://www.youtube.com/watch?v=...",
    "provider": "youtube",
    "title": "...",
    "thumbnail": "https://...",
    "caption": "..."
  },
  { "type": "audio", "url": "https://...", "title": "...", "artist": "...", "caption": "..." },
  {
    "type": "link",
    "url": "https://...",
    "title": "...",
    "description": "...",
    "thumbnail": "https://...",
    "caption": "..."
  },
  { "type": "quote", "text": "...", "cite": "..." },
  { "type": "callout", "text": "..." },
  { "type": "divider" },
  { "type": "note", "text": "..." },
  { "type": "linkLine", "label": "github", "url": "https://...", "note": "code and experiments" }
]
```

### Portfolio blocks

A work list holds projects:

```json
{
  "type": "workList",
  "items": [
    {
      "slug": "example-case-study",
      "title": "Example project",
      "category": "build",
      "summary": "One line that appears in the work list.",
      "tags": ["api", "security"],
      "status": "complete",
      "repoUrl": "https://github.com/juliusechndr/example",
      "cover": {
        "src": "assets/media/cover.png",
        "alt": "Project cover",
        "caption": "Optional"
      },
      "caseStudy": {
        "summary": "A short case-study summary.",
        "role": "Software engineer",
        "timeline": "2026",
        "stack": "Python, PostgreSQL",
        "status": "Complete",
        "sections": [
          {
            "id": "context",
            "title": "Context",
            "blocks": [
              { "type": "paragraph", "text": "The situation before the work began." }
            ]
          }
        ],
        "links": [
          { "label": "repository", "url": "https://github.com/juliusechndr/example" }
        ]
      }
    }
  ]
}
```

A focus list holds category labels and items:

```json
{
  "type": "focusList",
  "rows": [
    {
      "label": "build",
      "items": ["Design maintainable systems", "Automate repeatable work"]
    },
    {
      "label": "secure",
      "secure": true,
      "items": ["Map attack surfaces", "Harden the fixes"]
    }
  ]
}
```

`secure: true` uses the amber terminal styling for that category. Every focus label is available in every project category dropdown. Renaming a label cascades to matching projects; removing a label still used by a project is blocked.

A toolkit list:

```json
{
  "type": "toolkitList",
  "rows": [{ "label": "languages", "values": ["JavaScript", "Python"] }]
}
```

A contact card:

```json
{
  "type": "contactCard",
  "email": "hello@example.com",
  "github": "https://github.com/juliusechndr",
  "githubLabel": "github.com/juliusechndr",
  "status": "open to work",
  "links": [{ "label": "linkedin", "value": "linkedin.com/in/example", "url": "https://linkedin.com/in/example" }]
}
```

Principles:

```json
{ "type": "principles", "items": ["build for failure", "least privilege by default"] }
```

Legacy `content.json` files with `sections`, `work`, `focus`, `toolkit`, `about`, `contact`, `customSections`, or `sectionOrder` are normalized in memory by `content-model.js`. Saving writes the uniform `modules` schema.

## Case study pages

In edit mode, open a project's `⋯` properties prompt and choose **create case study**. Case-study sections use the same block renderer as modules. Use the **Case study** dock group to add a section, link, or cover image. Each section has a `::` grip to reorder it and **+ block** for any content/media block.

The work list links to:

```text
work/case-study.html?slug=your-slug
```

## Seasonal decorations

The site decorates itself automatically around three windows:

- **Christmas:** December 18 through January 1.
- **Halloween:** October 24 through November 7.
- **Chinese New Year:** seven days before through seven days after the lunar new year (date table in `seasonal.js`, covering 2024–2037).

The decoration is 8-bit/terminal style: a seasonal border, pixel-art sprites, a heading prefix, a small status-bar tag, and a greeting pop-up that shows the season and the year taken from the visitor's device. It respects `prefers-reduced-motion` (floating stops, border remains) and is excluded from print. The greeting appears once per browser session for the automatic seasons; preview URLs always show it.

The status-bar tag is a button: click it to turn decorations off. The command palette also supports:

```text
season              toggle off / auto
season off          disable decorations
season auto         return to the date-based season
season christmas    force a season (also cny, halloween)
```

The choice is stored in `localStorage` under `jcSeason`; `?season=` URLs override it for testing.

Preview a season at any time:

```text
https://juliusechndr.github.io/juliusechndr/?season=christmas
https://juliusechndr.github.io/juliusechndr/?season=cny
https://juliusechndr.github.io/juliusechndr/?season=halloween
https://juliusechndr.github.io/juliusechndr/?season=none
```

The id, title, modules, and block order are all content-driven; seasonal decoration is presentation only.

## Theme controls

The site follows the OS theme by default. The command palette can override it:

```text
theme              cycle auto → terminal → powershell
theme terminal     force the green terminal sheet
theme powershell   force the PowerShell blue sheet
theme auto         follow the OS again
```

The choice is stored in `localStorage` under `jcTheme` and is applied before CSS loads to avoid a flash. `edit.css` and `edit.js` are lazy-loaded only on `?edit=1` pages, so normal visitors do not download the editor.

## The intro

The landing page plays a smooth glyph-resolve `JC` intro once per browser session.

- Random ASCII glyphs resolve into the JC monogram inside a character-grid canvas, with a moving scanline, boot log, and progress bar.
- Replay it with the `intro` command in the command palette, or load the site with `?intro=1`.
- It is skipped automatically for visitors who prefer reduced motion and whenever owner edit mode is open.
- The animation lives in `intro-canvas.js` and `styles.css`; the timing and skip logic are in `script.js`.

## README edits

`README.md` is **only your GitHub profile display**. It is separate from the portfolio and is never loaded or saved by edit mode. Edit it directly on GitHub; the profile updates as soon as the `main` commit is saved. It stays on `main` and is excluded from the Pages build, so it is not served on the live domain.

## Screenshots and OG image

- `assets/og-image.png` is a 1200 × 630 screenshot of the dark terminal and is also used as the social preview image.
- `assets/apple-touch-icon.png` is rendered from its SVG at 180 × 180.

Re-capture the screenshots after changing content. When capturing with a fresh browser session, let the boot intro finish or set `sessionStorage.setItem('jcIntroSeenV2', '1')` first.

## Local preview

From the repo root:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/` for the public site and `http://localhost:8000/index.html?edit=1` for owner edit mode. The old `admin.html` redirects to edit mode.

Test both themes with the `theme` command, or with your browser's “Emulate CSS media feature prefers-color-scheme” setting while in `auto`, and check 360 px, 768 px, and 1440 px widths.

## If JSON is invalid

Edit mode validates the content before saving and refuses invalid JSON. If a manual edit leaves `content.json` invalid, the site keeps its built-in fallback copy and will not reflect the bad edit. Fix the JSON and commit again. Use your editor's JSON validation or a formatter before saving.
