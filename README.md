# Rosey A. Gutierrez: Personal Site & Portfolio

Source for my professional website: **https://roseyroseo.github.io/portfolio/**

A static site (plain HTML, CSS, and JavaScript, plus D3 for charts). There's no build step and nothing to install.
GitHub Actions deploys it to GitHub Pages on every push to `main`.

## Folder structure

```
portfolio/
├── index.html              Home page (summary, about me, featured projects)
├── projects/index.html     All projects, with year filter + search
├── resume/index.html       Resume viewer with a role dropdown
├── meta/index.html         GitHub activity across all my public repos
├── contact/index.html      Contact info + email form
│
├── assets/
│   ├── css/style.css       All styles (colors and fonts are set at the top)
│   ├── js/
│   │   ├── global.js       Shared: header, footer, theme picker, helpers
│   │   ├── home.js         Home page: featured projects
│   │   ├── projects.js     Projects page: cards, pie chart, search
│   │   ├── resume.js       Resume page: dropdown + PDF viewer
│   │   └── meta.js         Meta page: charts of GitHub activity
│   ├── img/                Cherry blossom photo + project thumbnails (WebP)
│   └── resumes/            Resume PDFs
│
├── data/
│   ├── projects.json       ← edit this to add projects
│   ├── resumes.json        ← edit this to add/rename resume versions
│   └── github-activity.json  (generated during deploy, not committed)
│
├── scripts/
│   └── fetch-github-activity.mjs   Collects data for the Meta page
└── .github/workflows/deploy.yml    Deploys to GitHub Pages
```

## Common updates

### Add a project

Add an entry to `data/projects.json`. Projects are sorted newest year first automatically.

```json
{
  "title": "My New Project",
  "year": "2026",
  "image": "assets/img/projects/my-new-project.webp",
  "description": "One or two sentences about what it is and what you found.",
  "featured": true,
  "links": {
    "site": "https://roseyroseo.github.io/my-new-project/",
    "repo": "https://github.com/Roseyroseo/my-new-project"
  }
}
```

| Field | Required | Notes |
|---|---|---|
| `title`, `year`, `description` | yes | |
| `image` | no | Path from the site root. Leave it out to show a simple placeholder. About 900px wide works well. |
| `featured` | no | `true` shows it on the Home page (the first 3 featured are shown). If none are featured, Home shows the 3 newest. |
| `links` | no | Any of `site`, `repo`, `report`, `slides`, `video`, `results`. Each one becomes a button on the card, and the title links to the first of site → repo → report. |

To make a WebP thumbnail: `convert screenshot.png -resize 900x\> -quality 82 my-new-project.webp` (ImageMagick), or use any online converter. PNG and JPG work too.

### Update or add a resume

1. Put the PDF in `assets/resumes/`.
2. Edit `data/resumes.json`. Each entry becomes an option in the dropdown:

```json
{ "id": "policy", "label": "Public Policy & Research", "file": "assets/resumes/Rosey-Gutierrez-Resume-Public-Policy.pdf", "description": "…" }
```

Each version has its own shareable link: `…/portfolio/resume/?role=policy`, `?role=data`, `?role=it`.
To update a resume, just replace the PDF and keep the same file name.

### Change my email, LinkedIn, or name

These appear in `SITE` at the top of `assets/js/global.js` (header, footer, contact form) and in `contact/index.html`.

### Change colors or fonts

Edit the variables at the top of `assets/css/style.css` (section 1). Each color has a light and dark value.

## Meta page (GitHub activity)

On each deploy, and once a day, the workflow runs `scripts/fetch-github-activity.mjs`. The script uses GitHub's API to collect commits from every public repo I own, plus my contribution calendar, and saves them to `data/github-activity.json` inside the deployed site. That file is never committed, so the repo history doesn't fill up with "Update code statistics" commits.

Notes:
- The commit charts cover repos **I own**. The contribution calendar also counts activity in class and team repos owned by others.
- GitHub pauses scheduled workflows after 60 days with no repo activity. If the Meta page stops updating, run the workflow by hand from the **Actions** tab, or push any change.

## Preview locally

The pages load JSON with `fetch`, so open them through a local server rather than double-clicking the file:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

To see the Meta page locally, generate its data first (Node 18+):

```bash
node scripts/fetch-github-activity.mjs
```

## Deployment

In the repo's **Settings → Pages**, *Source* must be set to **GitHub Actions** (it already is). Pushing to `main` deploys automatically.
