# Editing the portfolio

The site is content-driven: all site copy lives in **`content.json`**, and the published page renders it. Edit directly on the page in owner edit mode; the JSON file remains the source of truth and a manual fallback.

**Only you can change it.** Edit mode verifies that a GitHub token belongs to **juliusechndr**, and commits require write access to this repo. Visitors can read the site and `content.json`, but they cannot save changes.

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

- Click any text to edit it. Hovering shows the editable areas; there are no tabs or grouped forms.
- A **draggable editor dock** groups the controls by page heading: Profile, Selected work, Focus, Toolkit, About, Contact, any custom sections, and Case study on case-study pages. Drag it by its `::` header, collapse it with the `–` button, or reopen it after collapsing.
- Each dock group has its own actions: add a project, Focus row, Toolkit row, paragraph, contact link, content section, or content block. The `↑` / `↓` buttons move a whole section group.
- **Hide** keeps a section in `content.json` but removes it from the public page, navigation, and command palette. Use **show** to restore it. Custom sections can also be removed entirely.
- **+ content section** adds a modular section that can be placed anywhere in the page order. Section titles and descriptions are edited inline.
- Content sections and case studies support **blocks**: paragraph, heading, image, video, audio, link card, quote, callout, and divider. Use **+ block** at the end of a section to insert one.
- Drag blocks by their `::` grip to reorder them. Use `⋯` on a media block to edit its properties and `×` to remove it.
- The dock is view-only in the sense that the actual fields stay on the page; the dock is the clean action surface.
- Drag handles reorder projects within Work, rows within Focus/Toolkit, paragraphs within About, links within Contact, blocks within a section, and sections within a case study.
- Section headings have their own `::` grip; drag a whole section by its heading to change the page order. Section order is saved in `content.json` and reflected in the public page, overview links, and command palette.
- The `⋯` control on a project opens a small terminal-style properties prompt for its slug, repository URL, custom case-study URL, and case-study actions. Use the `▣` control on a project to add a cover image.
- Project category chips are **dropdowns populated from Focus labels**. Add a new Focus row and its label becomes available in every project category dropdown immediately. Renaming a Focus label cascades to projects using that category; removing a category still in use is blocked until the projects are reassigned. Free-form descriptor tags remain separate.
- Case-study pages open in edit mode and let you edit the title, summary, role, timeline, stack, status, links, sections, and media blocks in place. The **Case study** dock group can add a section, link, or cover image.
- Use the dock’s **save**, **discard**, and **exit** controls, or `Ctrl/Cmd+S`, to commit. The intro is skipped in edit mode.

### Images, video, audio, and links

- **Image:** paste an image URL or choose a file. Uploaded images are committed to **`assets/media/`** through the same GitHub token and use a unique filename. Images are limited to 8 MB and PNG/JPG/GIF/WebP/SVG/AVIF.
- **Video:** paste a YouTube, Instagram, TikTok, Vimeo, or direct video URL. A thumbnail is resolved when possible: YouTube uses its thumbnail, Instagram uses the public image endpoint, and TikTok uses TikTok oEmbed. A generic noembed lookup is the fallback. If lookup fails, paste a thumbnail URL manually.
- **Audio:** paste a direct audio file URL or a Spotify track/album/playlist/episode/show link.
- **Link:** create a titled link card with an optional description and thumbnail.
- Video posters load the thumbnail only; the actual YouTube/Instagram/TikTok/Vimeo iframe is created after the visitor clicks play. YouTube uses the privacy-enhanced `youtube-nocookie.com` host.
- Media URLs and uploaded paths are validated. Third-party embeds are limited to supported providers; arbitrary iframe HTML is not accepted.

Save writes **`content.json`** to `main`; uploading images creates separate **`assets/media/`** commits at the moment you insert the image. The existing **Sync main to pages** workflow publishes the site in about 1–2 minutes. If you discard a draft after uploading, the unused image remains in the repo until you delete it.

### README is separate

- **`README.md` is only the display for your GitHub profile.** The portfolio editor never reads or writes it.
- Edit the README directly on GitHub. It is not part of the site UI and does not need the Pages workflow.
- Site content is `content.json` plus any images uploaded under `assets/media/`.
- The generated `pages` branch excludes `README.md` and `CONTENT.md`. If the raw files are still reachable on the live domain, GitHub Pages is still deploying from `main`; switch **Settings → Pages → Build and deployment → Source** to the `pages` branch / root. The README stays on `main` for your GitHub profile either way.

### Security notes

- The token is stored in **`sessionStorage`** for that browser tab only; it is cleared when you sign out or close the tab.
- The token is sent only to `api.github.com`. It is never written to the repo or sent to any other server.
- Thumbnail lookup sends the **public media URL** (not the token) to the relevant platform oEmbed endpoint or `noembed.com` fallback. If you do not want that request, paste a thumbnail URL manually.
- Use a private device. Sign out when done. Create a new token if it expires or is exposed, and revoke the old one in GitHub settings.
- Edit mode is the public page with `?edit=1`; the token check is what protects writes.

## Quick edit links

- [Edit content.json](https://github.com/juliusechndr/juliusechndr/edit/main/content.json)
- [Edit README.md on GitHub](https://github.com/juliusechndr/juliusechndr/edit/main/README.md) — GitHub profile only, not site content
- [View the publish workflow](https://github.com/juliusechndr/juliusechndr/actions/workflows/sync-pages.yml)

## How publishing works

1. You save from edit mode, or edit `content.json` on `main` through GitHub.
2. The **Sync main to pages** workflow mirrors the site files to the `pages` branch. `README.md`, `CONTENT.md`, and `.github/` stay on `main`; the branch excludes them from the deployment.
3. GitHub Pages deploys from the configured source. For a site-only deployment, set it to the `pages` branch / root.
4. The live site updates in roughly 1–2 minutes.

Do **not** edit the `pages` branch. It is a generated mirror. If an update does not appear, open the Actions tab and re-run **Sync main to pages**. If the live site still exposes `/README.md` or `/CONTENT.md`, the Pages source is still `main`; change it to `pages` in repository settings.

## What lives where

| File | Purpose |
| --- | --- |
| `content.json` | All site content — the source of truth |
| `index.html` | Terminal shell; content is rendered into it; `?edit=1` opens owner edit mode |
| `edit.js` | In-place editing, dock, modules, blocks, media, token gate, and GitHub save |
| `edit.css` | Edit-mode affordances, dock, block tools, media menu, and properties prompt |
| `styles.css` | Both themes, layout, media blocks, and intro canvas presentation |
| `script.js` | Content renderer, module/block rendering, command palette, intro, case studies |
| `media.js` | Shared media URL parsing and relative-path resolution |
| `intro-canvas.js` | Glyph-resolve ASCII intro animation |
| `work/case-study.html` | One reusable case-study page, rendered by `?slug=` |
| `work/case-study-template.html` | Optional custom HTML template for advanced layouts |
| `admin.html` | Legacy redirect to `index.html?edit=1` |
| `assets/` | Banners, favicons, social image, README previews |
| `assets/media/` | Images uploaded through edit mode |
| `README.md` | GitHub profile README only — never loaded by the portfolio |
| `CONTENT.md` | This guide — docs only, not deployed |

## content.json fields

- **`profile`** — name, role, `roleParts` (shown in the session header), status, tagline, lede.
- **`sections`** — titles and intros for the five built-in sections: `work`, `focus`, `toolkit`, `about`, and `contact`.
- **`sectionOrder`** — optional array controlling the public section order, including custom section IDs. Default: `["work","focus","toolkit","about","contact"]`; missing entries are appended automatically.
- **`hiddenSections`** — optional array of section IDs hidden from the public page, navigation, and command palette.
- **`customSections`** — optional array of modular content sections. Each has an `id`, `title`, optional `lede`, and a `blocks` array. See the block schema below.
- **`notes`** — the response note, focus footer note, and end-of-session line.
- **`work`** — the selected work items. Add, remove, or reorder them. Each item’s `category` should match a Focus label; its `tags` remain free-form descriptors. Optional `cover`: `{ "src": "...", "alt": "...", "caption": "..." }`.
- **`focus`** — rows under Focus. Each has a `label` and `items` array. Focus labels are the canonical project categories. Add `"secure": true` for the amber styling; other labels use the standard tag style.
- **`toolkit`** — rows under Toolkit. Each has a `label` and `values` array.
- **`about`** — `paragraphs` array and `principles` array.
- **`contact`** — email, GitHub URL/label, status, and optional `links` for LinkedIn, résumé, etc.

All strings are plain text. Links must be `https://`, `http://`, `mailto:`, or a relative path. Media URLs must be `https://`, `http://`, or a relative `assets/...` path.

### Content blocks

Blocks are used by custom sections and by case-study sections. Supported `type` values:

```json
[
  { "type": "paragraph", "text": "..." },
  { "type": "heading", "text": "..." },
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
    "thumbnail": "https://..."
  },
  { "type": "quote", "text": "...", "cite": "..." },
  { "type": "callout", "text": "..." },
  { "type": "divider" }
]
```

A custom section example:

```json
{
  "customSections": [
    {
      "id": "field-notes",
      "title": "Field notes",
      "lede": "Short experiments and media.",
      "blocks": [
        { "type": "paragraph", "text": "Notes from the work." },
        { "type": "image", "src": "assets/media/example.png", "alt": "A diagram" }
      ]
    }
  ],
  "sectionOrder": ["work", "focus", "toolkit", "about", "field-notes", "contact"]
}
```

Only supported block types and media providers are rendered. Arbitrary HTML or iframe URLs are ignored.

## Case study pages

In edit mode, open a project’s `⋯` properties prompt and choose **create case study**. Open the generated link and edit the page in place: title, summary, role, timeline, stack, status, links, sections, and media blocks. Use the **Case study** dock group to add a section, a link, or a cover image; use each section’s toolbar for paragraphs, bullets, and callouts, and **+ block** for media. The `::` grips reorder sections and blocks. The category chip on the work card is a dropdown built from Focus labels.

The work list automatically links to:

```text
work/case-study.html?slug=your-slug
```

For a manual fallback, add a unique `slug` to a work item and add a `caseStudy` object. Example:

```json
{
  "slug": "example-case-study",
  "title": "Example case study",
  "category": "build",
  "summary": "One line that appears in the work list.",
  "tags": ["api", "security"],
  "status": "complete",
  "repoUrl": "https://github.com/juliusechndr/example",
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
        "paragraphs": ["The situation before the work began."]
      },
      {
        "id": "approach",
        "title": "Approach",
        "paragraphs": ["What you built and why."],
        "bullets": ["Tradeoff one.", "Tradeoff two."],
        "blocks": [
          { "type": "image", "src": "assets/media/architecture.png", "alt": "Architecture diagram" },
          { "type": "video", "url": "https://youtu.be/example", "provider": "youtube" }
        ]
      },
      {
        "id": "results",
        "title": "Results",
        "paragraphs": ["What changed."],
        "callout": "The one result you want a reader to remember."
      }
    ],
    "links": [
      { "label": "repository", "url": "https://github.com/juliusechndr/example" }
    ]
  }
}
```

- `category` can be any current Focus label.
- `sections` can have `paragraphs`, `bullets`, an optional `callout`, and a `blocks` array.
- Add an optional project `cover` to show an image on the work card and at the top of the case study.
- Use a custom `caseStudyUrl` instead if you want to point at a hand-built page.
- `work/case-study-template.html` remains available for a custom layout, but it is not needed for normal case studies.

## The intro

The landing page plays a smooth glyph-resolve `JC` intro once per browser session.

- Random ASCII glyphs resolve into the JC monogram inside a character-grid canvas, with a moving scanline, boot log, and progress bar.
- Replay it with the `intro` command in the composer, or load the site with `?intro=1`.
- It is skipped automatically for visitors who prefer reduced motion and whenever owner edit mode is open.
- The name and role are pulled from `profile`.
- The animation lives in `intro-canvas.js` and `styles.css`; the timing and skip logic are in `script.js`.

## README edits

`README.md` is **only your GitHub profile display**. It is separate from the portfolio and is never loaded or saved by edit mode. Edit it directly on GitHub; the profile updates as soon as the `main` commit is saved. It is not deployed with the site. If you change the selected-work table or contact details in the portfolio, update the README table manually too.

## Screenshots and OG image

- `assets/og-image.png` is a 1200 × 630 screenshot of the dark terminal.
- `assets/portfolio-powershell.png` and `assets/portfolio-terminal.png` are 1200 × 630 README previews.
- `assets/apple-touch-icon.png` is rendered from its SVG at 180 × 180.

Re-capture the screenshots after changing content. When capturing with a fresh browser session, let the boot intro finish or set `sessionStorage.setItem('jcIntroSeenV2', '1')` first.

## Local preview

From the repo root:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/` for the public site and `http://localhost:8000/index.html?edit=1` for owner edit mode. The old `admin.html` redirects to edit mode.

Test both themes with your browser's “Emulate CSS media feature prefers-color-scheme” setting, and check 360 px, 768 px, and 1440 px widths.

## If JSON is invalid

Edit mode validates the content before saving and refuses invalid JSON. If a manual edit leaves `content.json` invalid, the site keeps its built-in fallback copy and will not reflect the bad edit. Fix the JSON and commit again. Use your editor's JSON validation or a formatter before saving.
