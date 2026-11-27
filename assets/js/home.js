/**
 * home.js — Home page.
 *
 * Shows the "Featured projects" cards. To choose which projects appear,
 * add  "featured": true  to them in data/projects.json.
 * If none are marked, the newest MAX_FEATURED projects are shown.
 */
import { loadProjects, renderProjectCard, el } from './global.js';

const MAX_FEATURED = 3;

async function showFeaturedProjects() {
  const container = document.getElementById('featured-projects');
  if (!container) return;

  try {
    const projects = await loadProjects();
    const featured = projects.filter((p) => p.featured);
    const toShow = (featured.length ? featured : projects).slice(0, MAX_FEATURED);
    container.replaceChildren(...toShow.map((p) => renderProjectCard(p, 'h3')));
  } catch (error) {
    console.error(error);
    container.replaceChildren(el('p', { class: 'notice' }, 'Projects could not be loaded right now.'));
  }
}

showFeaturedProjects();
