/**
 * projects.js — Projects page.
 *
 * Shows every project from data/projects.json with two filters that work together:
 *   - a pie chart / legend of projects per year (click a year to filter, click again to clear)
 *   - a keyword search over title, description, and year
 *
 * The pie chart always shows the years for the projects that match the search,
 * so the two filters stay in sync.
 */
import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm';
import { loadProjects, renderProjectCard, el } from './global.js';

/** Filter state */
let allProjects = [];
let query = '';
let selectedYear = null; // null = all years

const container = document.querySelector('.projects');
const searchInput = document.querySelector('.search-bar');
const resultCount = document.querySelector('.result-count');
const svg = d3.select('#projects-pie-plot');
const legend = d3.select('.legend');

/* Muted blossom-to-sky palette so the chart matches the site */
const colors = d3.scaleOrdinal([
  '#e58fa6', '#8fb3d9', '#c9a0dc', '#f2c38b', '#9fd3c7', '#d98f8f', '#a7b7c8', '#e7b7c8',
]);

/** Projects matching the search box (ignores the year filter). */
function matchingSearch() {
  const q = query.trim().toLowerCase();
  if (!q) return allProjects;
  return allProjects.filter((p) =>
    [p.title, p.description, p.year].join(' ').toLowerCase().includes(q),
  );
}

/** Re-draw everything from the current filter state. */
function update() {
  const searched = matchingSearch();

  // If the selected year no longer has any matching projects, clear it
  if (selectedYear && !searched.some((p) => p.year === selectedYear)) selectedYear = null;

  const visible = selectedYear ? searched.filter((p) => p.year === selectedYear) : searched;

  renderCards(visible);
  renderPieChart(searched);
  resultCount.textContent = `Showing ${visible.length} of ${allProjects.length} projects`
    + (selectedYear ? ` from ${selectedYear}` : '');
}

function renderCards(projects) {
  if (!projects.length) {
    container.replaceChildren(el('p', { class: 'notice' }, 'No projects match your search.'));
    return;
  }
  container.replaceChildren(...projects.map((p) => renderProjectCard(p, 'h2')));
}

function toggleYear(year) {
  selectedYear = selectedYear === year ? null : year;
  update();
}

/**
 * Pie chart + legend of project counts by year.
 * @param {Object[]} projects  the projects to count
 */
function renderPieChart(projects) {
  // Count projects per year, newest year first
  const data = d3
    .rollups(projects, (v) => v.length, (d) => d.year)
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => d3.descending(a.year, b.year));

  colors.domain(allProjects.map((p) => p.year)); // fixed color per year
  const arc = d3.arc().innerRadius(18).outerRadius(50);
  const pie = d3.pie().value((d) => d.count).sort(null);

  svg.selectAll('path')
    .data(pie(data), (d) => d.data.year)
    .join('path')
    .attr('d', arc)
    .attr('fill', (d) => colors(d.data.year))
    .classed('selected', (d) => d.data.year === selectedYear)
    .on('click', (_, d) => toggleYear(d.data.year))
    .selectAll('title')
    .data((d) => [d])
    .join('title')
    .text((d) => `${d.data.year}: ${d.data.count} project${d.data.count === 1 ? '' : 's'}`);

  // Legend: real buttons so the filter works with a keyboard too
  legend.selectAll('li')
    .data(data, (d) => d.year)
    .join((enter) => {
      const li = enter.append('li');
      li.append('button').attr('type', 'button');
      return li;
    })
    .select('button')
    .attr('style', (d) => `--color:${colors(d.year)}`)
    .attr('aria-pressed', (d) => String(d.year === selectedYear))
    .html((d) => `<span class="swatch"></span>${d.year} <span>(${d.count})</span>`)
    .on('click', (_, d) => toggleYear(d.year));
}

async function init() {
  try {
    allProjects = await loadProjects();
  } catch (error) {
    console.error(error);
    container.replaceChildren(el('p', { class: 'notice' }, 'Projects could not be loaded right now.'));
    return;
  }

  searchInput.addEventListener('input', (event) => {
    query = event.target.value;
    update();
  });

  update();
}

init();
