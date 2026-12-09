# Editing the portfolio

The site is content-driven. You should only need to edit **`content.json`** on GitHub — no HTML, CSS, or JavaScript.

**Only you can change it.** The site is static and has no public editor. GitHub write access to this repo is the permission gate. Visitors can read `content.json`, but they cannot commit changes.

## Quick edit links

- [Edit content.json](https://github.com/juliusechndr/juliusechndr/edit/main/content.json)
- [Edit README.md](https://github.com/juliusechndr/juliusechndr/edit/main/README.md)
- [View the publish workflow](https://github.com/juliusechndr/juliusechndr/actions/workflows/sync-pages.yml)

Edit the file, commit to `main`, and wait for the workflow.

## How publishing works

1. You edit `content.json` (or `README.md`) on the `main` branch through GitHub.
2. The **Sync main to pages** workflow mirrors `main` to the `pages` branch.
3. GitHub Pages deploys from `pages`.
4. The live site updates in roughly 1–2 minutes.

Do **not** edit the `pages` branch. It is a generated mirror. If an update does not appear, open the Actions tab and re-run **Sync main to pages**.

## What lives where

| File | Purpose |
| --- | --- |
| `content.json` | All site content — edit this |
| `index.html` | Terminal shell; content is rendered into it |
| `styles.css` | Both themes and layout |
| `script.js` | Content renderer, command palette, intro, case studies |
| `work/case-study.html` | One reusable case-study page, rendered by `?slug=` |
| `work/case-study-template.html` | Optional custom HTML template for advanced layouts |
| `assets/` | Banners, favicons, social image, README previews |
| `README.md` | GitHub profile README (Markdown) |

## content.json fields

- **`profile`** — name, role, `roleParts` (shown in the session header), status, tagline, lede.
- **`sections`** — titles and intros for `work`, `focus`, `toolkit`, `about`, and `contact`.
- **`notes`** — the response note, focus footer note, and end-of-session line.
- **`work`** — the selected work items. Add, remove, or reorder them.
- **`focus`** — rows under Focus. Each has a `label` and `items` array. Add `"secure": true` for the amber styling.
- **`toolkit`** — rows under Toolkit. Each has a `label` and `values` array.
- **`about`** — `paragraphs` array and `principles` array.
- **`contact`** — email, GitHub URL/label, status, and optional `links` for LinkedIn, résumé, etc.

All strings are plain text. Links must be `https://`, `http://`, `mailto:`, or a relative path.

## Adding a case study without HTML

Add a work item with a unique `slug`, then add a `caseStudy` object to it. The work list automatically links to:

```text
work/case-study.html?slug=your-slug
```

Example:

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
        "bullets": ["Tradeoff one.", "Tradeoff two."]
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

- `category` can be `build` or `secure`.
- `sections` can have `paragraphs`, `bullets`, and an optional `callout`.
- Use a custom `caseStudyUrl` instead if you want to point at a hand-built page.
- `work/case-study-template.html` remains available for a custom layout, but it is not needed for normal case studies.

## The intro

The landing page plays a short ASCII `JC` boot sequence once per browser session.

- Replay it with the `intro` command in the composer, or load the site with `?intro=1`.
- It is skipped automatically for visitors who prefer reduced motion.
- The name and role are pulled from `profile`.
- The animation lives in `index.html` and `styles.css`; the timing and skip logic are in `script.js`.

## README edits

`README.md` is a normal Markdown file for your GitHub profile. It is separate from `content.json`; edit it directly on GitHub. The profile updates as soon as the `main` commit is saved. If you change the selected-work table or contact details in the portfolio, update the README table manually too.

## Screenshots and OG image

- `assets/og-image.png` is a 1200 × 630 screenshot of the dark terminal.
- `assets/portfolio-powershell.png` and `assets/portfolio-terminal.png` are 1200 × 630 README previews.
- `assets/apple-touch-icon.png` is rendered from its SVG at 180 × 180.

Re-capture the screenshots after changing content. When capturing with a fresh browser session, let the boot intro finish or set `sessionStorage.setItem('jcIntroSeen', '1')` first.

## Local preview

From the repo root:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/`.

Test both themes with your browser's “Emulate CSS media feature prefers-color-scheme” setting, and check 360 px, 768 px, and 1440 px widths.

## If JSON is invalid

The site keeps its built-in fallback copy and the page will not reflect the bad edit. Fix the JSON and commit again. Use your editor's JSON validation or a formatter before saving.
