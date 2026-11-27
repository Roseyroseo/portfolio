/**
 * resume.js — Resume page.
 *
 * Builds a dropdown from data/resumes.json and shows the chosen PDF.
 *
 * To add, remove, or rename a resume version:
 *   1. Put the PDF in assets/resumes/
 *   2. Add or edit its entry in data/resumes.json
 *
 * Each version gets its own link you can send to employers, e.g.
 *   https://roseyroseo.github.io/portfolio/resume/?role=policy
 * (the value after ?role= is the "id" in resumes.json).
 */
import { asset, fetchJSON, el } from './global.js';

const select = document.getElementById('resume-select');
const download = document.getElementById('resume-download');
const description = document.getElementById('resume-description');
const frame = document.getElementById('resume-frame');

/** Ask the server whether a file exists, so we can show a clear message if not. */
async function fileExists(url) {
  try {
    const response = await fetch(url, { method: 'HEAD' });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Show one resume.
 * @param {{id: string, label: string, file: string, description?: string}} resume
 */
async function showResume(resume) {
  const url = asset(resume.file);
  description.textContent = resume.description || '';
  download.href = url;

  // Keep the address bar in sync so the current version can be shared
  const params = new URLSearchParams(location.search);
  params.set('role', resume.id);
  history.replaceState(null, '', `?${params}`);

  if (!(await fileExists(url))) {
    download.hidden = true;
    frame.replaceChildren(
      el('p', { class: 'notice' }, `The ${resume.label} resume isn't available yet. Please check back soon.`),
    );
    return;
  }

  download.hidden = false;
  // <iframe> uses the browser's built-in PDF viewer. Phones that can't display
  // PDFs inline get the link inside it instead.
  frame.replaceChildren(
    el('iframe', {
      class: 'resume-viewer',
      src: `${url}#view=FitH`,
      title: `${resume.label} resume (PDF)`,
    }),
    el('p', { class: 'form-hint' },
      'Trouble viewing? ',
      el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open the PDF in a new tab'),
      '.',
    ),
  );
}

async function init() {
  let resumes;
  try {
    resumes = await fetchJSON(asset('data/resumes.json'));
  } catch (error) {
    console.error(error);
    frame.replaceChildren(el('p', { class: 'notice' }, 'Resumes could not be loaded right now.'));
    return;
  }

  select.replaceChildren(...resumes.map((r) => el('option', { value: r.id }, r.label)));

  // Start on the version named in ?role=..., otherwise the first one
  const requested = new URLSearchParams(location.search).get('role');
  const initial = resumes.find((r) => r.id === requested) || resumes[0];
  select.value = initial.id;
  showResume(initial);

  select.addEventListener('change', () => {
    showResume(resumes.find((r) => r.id === select.value));
  });
}

init();
