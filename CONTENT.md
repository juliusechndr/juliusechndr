# Editing the portfolio

The site is content-driven: all site copy lives in **`content.json`**, and the published page renders it. Use the owner-only admin panel for normal edits; the JSON file remains the source of truth and a manual fallback.

**Only you can change it.** The admin panel verifies that a GitHub token belongs to **juliusechndr**, and commits require write access to this repo. Visitors can read the site and `content.json`, but they cannot save changes.

## Owner admin panel

Open and bookmark:

**https://juliusechndr.github.io/juliusechndr/admin.html**

### One-time token setup

1. Open [GitHub → fine-grained personal access tokens](https://github.com/settings/personal-access-tokens/new).
2. Repository access: **Only select repositories** → `juliusechndr/juliusechndr`.
3. Permissions: **Contents — Read and write**; Metadata — Read-only.
4. Set a short expiry, generate the token, and copy it.

Paste the token into the admin page and click **verify & open**. The page calls GitHub's `/user` endpoint and only accepts a token belonging to `juliusechndr`.

### What you can edit

- **overview** — name, role, status, tagline, lede, section headings, and terminal notes.
- **work** — projects and full case-study pages, including slugs, tags, summaries, and sections.
- **focus + toolkit** — the two rows under Focus and the Toolkit table.
- **about + contact** — bio, principles, email, GitHub link, and extra contact rows.
- **new project** — a guided form that creates a work item and optional case-study page.
- **README** — the GitHub profile README, saved to `main`.
- **raw JSON** — an advanced editor for any field not covered by the forms.

Click **save to GitHub**. The admin commits `content.json` (and `README.md` if you changed it) to `main`; the existing **Sync main to pages** workflow publishes the site in about 1–2 minutes. The status bar shows the result.

### Writing a case study

In the case-study body field, use a small Markdown-like format:

- `## Heading` starts a section.
- A blank line separates paragraphs.
- `- item` creates a bullet.
- `> text` creates a callout.
- `label | url` lines in the links field create case-study links.

The same content is rendered at `work/case-study.html?slug=your-slug`.

### Security notes

- The token is stored in **`sessionStorage`** for that browser tab only; it is cleared when you sign out or close the tab.
- The token is sent only to `api.github.com`. It is never written to the repo or sent to any other server.
- Use a private device. Sign out when done. Create a new token if it expires or is exposed, and revoke the old one in GitHub settings.
- The admin page is marked `noindex`, but it is still a public URL; the token check is what protects writes.

## Quick edit links

- [Edit content.json](https://github.com/juliusechndr/juliusechndr/edit/main/content.json)
- [Edit README.md](https://github.com/juliusechndr/juliusechndr/edit/main/README.md)
- [View the publish workflow](https://github.com/juliusechndr/juliusechndr/actions/workflows/sync-pages.yml)

Edit the file, commit to `main`, and wait for the workflow.

## How publishing works

1. You save from the admin panel, or edit `content.json` / `README.md` on the `main` branch through GitHub.
2. The **Sync main to pages** workflow mirrors `main` to the `pages` branch.
3. GitHub Pages deploys from `pages`.
4. The live site updates in roughly 1–2 minutes.

Do **not** edit the `pages` branch. It is a generated mirror. If an update does not appear, open the Actions tab and re-run **Sync main to pages**.

## What lives where

| File | Purpose |
| --- | --- |
| `content.json` | All site content — the source of truth |
| `admin.html` | Owner-only content admin shell |
| `admin.css` | Admin layout and form styling |
| `admin.js` | Token auth, GitHub API, editor, and project forms |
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

`README.md` is a normal Markdown file for your GitHub profile. Open the **README** tab in the admin panel to load and save it, or edit it directly on GitHub. It is separate from `content.json`; the GitHub profile updates as soon as the `main` commit is saved. If you change the selected-work table or contact details in the portfolio, update the README table too.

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

Then open `http://localhost:8000/` and `http://localhost:8000/admin.html`.

Test both themes with your browser's “Emulate CSS media feature prefers-color-scheme” setting, and check 360 px, 768 px, and 1440 px widths.

## If JSON is invalid

The admin's raw JSON editor and save action reject invalid JSON before committing. If a manual edit leaves `content.json` invalid, the site keeps its built-in fallback copy and will not reflect the bad edit. Fix the JSON and commit again. Use your editor's JSON validation or a formatter before saving.
