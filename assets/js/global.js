/**
 * global.js — shared code loaded by every page.
 *
 * What it does:
 *   1. Builds the site header (name, navigation, theme picker) and footer,
 *      so they only have to be edited here, not in every HTML file.
 *   2. Remembers the visitor's light/dark theme choice.
 *   3. Exports small helpers other scripts import:
 *        - SITE         site-wide settings (name, email, links)
 *        - asset()      turns a site-relative path into a working URL
 *        - fetchJSON()  loads a JSON file
 *        - el()         creates DOM elements without building HTML strings
 *        - renderProjectCard()  draws one project card (used on Home + Projects)
 *
 * Every page loads it with:
 *   <script type="module" src="../assets/js/global.js"></script>
 */

/* ------------------------------------------------------------------ */
/* Site settings — edit these when your details change                 */
/* ------------------------------------------------------------------ */

export const SITE = {
  name: 'Rosey A. Gutierrez',
  email: 'rgutierrezmeza@ucsd.edu',
  githubUser: 'Roseyroseo',
  linkedin: 'https://www.linkedin.com/in/rosey-a-gutierrez',
};

/** Navigation links, in display order. Internal paths are relative to the site root. */
const PAGES = [
  { url: '', title: 'Home' },
  { url: 'projects/', title: 'Projects' },
  { url: 'resume/', title: 'Resume' },
  { url: 'meta/', title: 'Meta' },
  { url: 'contact/', title: 'Contact' },
];

/* ------------------------------------------------------------------ */
/* Base path                                                           */
/* ------------------------------------------------------------------ */

/**
 * The site root, worked out from where this file lives
 * (global.js is always at <root>/assets/js/global.js).
 *
 * This replaces the old hard-coded '/portfolio/', so links work both on
 * GitHub Pages (https://roseyroseo.github.io/portfolio/) and when you preview
 * locally (http://localhost:8000/) without changing anything.
 */
export const BASE_URL = new URL('../../', import.meta.url);

/**
 * Turn a site-relative path (e.g. "assets/img/x.webp" or "projects/")
 * into an absolute URL. Full URLs ("https://...") are returned unchanged.
 * @param {string} path
 * @returns {string}
 */
export function asset(path = '') {
  if (/^[a-z]+:\/\//i.test(path)) return path;
  return new URL(path.replace(/^\/+/, ''), BASE_URL).href;
}

/* ------------------------------------------------------------------ */
/* DOM + data helpers                                                  */
/* ------------------------------------------------------------------ */

/**
 * Create an element. Text is set with textContent, so data can never
 * inject HTML by accident.
 *
 *   el('a', { href: '/x', class: 'btn' }, 'Click me')
 *
 * @param {string} tag
 * @param {Object} [attrs]  attributes; `class` and `text` are supported
 * @param {...(Node|string|null|false)} children
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child);
  }
  return node;
}

/**
 * Fetch and parse a JSON file.
 * Throws on failure so callers can show a friendly message.
 * @param {string} url
 * @returns {Promise<any>}
 */
export async function fetchJSON(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load ${url} (${response.status} ${response.statusText})`);
  }
  return response.json();
}

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

/** Button labels for each kind of link a project can have in projects.json. */
const LINK_LABELS = {
  site: 'View site',
  repo: 'Code',
  report: 'Report',
  slides: 'Slides',
  video: 'Video',
  results: 'Results',
};

/**
 * Load data/projects.json, newest first.
 * Projects keep their order from the JSON file within the same year.
 * @returns {Promise<Object[]>}
 */
export async function loadProjects() {
  const projects = await fetchJSON(asset('data/projects.json'));
  return projects
    .map((p, i) => ({ ...p, _order: i }))
    .sort((a, b) => Number(b.year) - Number(a.year) || a._order - b._order);
}

/**
 * Build one project card.
 *
 * Expected shape (see README for details):
 *   { title, year, description, image?, featured?, links?: { site?, repo?, report?, ... } }
 * The old single "url" field is still understood and treated as links.site.
 *
 * @param {Object} project
 * @param {string} [headingLevel='h3']
 * @returns {HTMLElement} an <article class="project-card">
 */
export function renderProjectCard(project, headingLevel = 'h3') {
  const links = { ...(project.url ? { site: project.url } : {}), ...(project.links || {}) };
  const primaryUrl = links.site || links.repo || links.report || links.slides || links.video || links.results;

  const media = project.image
    ? el('img', { src: asset(project.image), alt: '', loading: 'lazy' })
    : el('div', { class: 'project-card__placeholder', 'aria-hidden': 'true' }, project.title.charAt(0));

  const title = el(headingLevel, { class: 'project-card__title' },
    primaryUrl
      ? el('a', { href: primaryUrl, target: '_blank', rel: 'noopener noreferrer' }, project.title)
      : project.title,
  );

  const linkButtons = Object.entries(links)
    .filter(([, href]) => href)
    .map(([kind, href]) =>
      el('a', {
        class: 'project-card__link',
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        'aria-label': `${LINK_LABELS[kind] || kind}: ${project.title} (opens in a new tab)`,
      }, LINK_LABELS[kind] || kind),
    );

  return el('article', { class: 'project-card' },
    el('div', { class: 'project-card__media' }, media),
    el('div', { class: 'project-card__body' },
      el('p', { class: 'project-card__year' }, String(project.year)),
      title,
      el('p', { class: 'project-card__desc' }, project.description),
      linkButtons.length ? el('div', { class: 'project-card__links' }, linkButtons) : null,
    ),
  );
}

/* ------------------------------------------------------------------ */
/* Theme (light / dark / automatic)                                     */
/* ------------------------------------------------------------------ */

/**
 * Apply a color scheme and remember it.
 * The CSS uses `light-dark()` colors, so changing `color-scheme` on <html>
 * is all it takes to switch every color on the page.
 * @param {'light dark'|'light'|'dark'} scheme
 */
function setColorScheme(scheme) {
  document.documentElement.style.colorScheme = scheme;
  try {
    localStorage.colorScheme = scheme;
  } catch {
    /* storage can be blocked (private mode); the theme still applies */
  }
}

function savedColorScheme() {
  try {
    return localStorage.colorScheme || 'light dark';
  } catch {
    return 'light dark';
  }
}

/* ------------------------------------------------------------------ */
/* Header and footer                                                   */
/* ------------------------------------------------------------------ */

function buildHeader() {
  const nav = el('nav', { class: 'site-nav', 'aria-label': 'Main' });
  for (const page of PAGES) {
    const a = el('a', { href: asset(page.url) }, page.title);
    // Highlight the current page (treat /resume and /resume/index.html the same)
    const here = location.pathname.replace(/index\.html$/, '');
    if (a.pathname === here) {
      a.classList.add('current');
      a.setAttribute('aria-current', 'page');
    }
    nav.append(a);
  }

  const select = el('select', { id: 'theme-select', 'aria-label': 'Color theme' },
    el('option', { value: 'light dark' }, 'Auto'),
    el('option', { value: 'light' }, 'Light'),
    el('option', { value: 'dark' }, 'Dark'),
  );
  select.value = savedColorScheme();
  select.addEventListener('input', (event) => setColorScheme(event.target.value));

  const header = el('header', { class: 'site-header' },
    el('div', { class: 'site-header__inner' },
      el('a', { class: 'site-brand', href: asset('') }, SITE.name),
      nav,
      el('label', { class: 'theme-picker' }, el('span', { class: 'visually-hidden' }, 'Theme'), select),
    ),
  );

  // Lets keyboard users jump past the navigation
  const skip = el('a', { class: 'skip-link', href: '#main' }, 'Skip to content');
  document.body.prepend(skip, header);
}

function buildFooter() {
  const footer = el('footer', { class: 'site-footer' },
    el('div', { class: 'site-footer__inner' },
      el('p', {}, `© ${new Date().getFullYear()} ${SITE.name}`),
      el('ul', { class: 'site-footer__links' },
        el('li', {}, el('a', { href: `mailto:${SITE.email}` }, 'Email')),
        el('li', {}, el('a', { href: SITE.linkedin, target: '_blank', rel: 'noopener noreferrer' }, 'LinkedIn')),
        el('li', {}, el('a', { href: `https://github.com/${SITE.githubUser}`, target: '_blank', rel: 'noopener noreferrer' }, 'GitHub')),
      ),
    ),
  );
  document.body.append(footer);
}

/* ------------------------------------------------------------------ */
/* Contact form                                                        */
/* ------------------------------------------------------------------ */

/**
 * The contact form has no server behind it: on submit it opens the
 * visitor's email app with the subject and message filled in.
 */
function setUpContactForm() {
  const form = document.getElementById('contact-form');
  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const params = [...data]
      .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
      .join('&');
    location.href = `mailto:${SITE.email}?${params}`;
  });
}

/* ------------------------------------------------------------------ */
/* Run on every page                                                   */
/* ------------------------------------------------------------------ */

setColorScheme(savedColorScheme());
buildHeader();
buildFooter();
setUpContactForm();
