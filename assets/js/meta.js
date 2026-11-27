/**
 * meta.js — Meta page: account-wide GitHub activity.
 *
 * Reads data/github-activity.json, which scripts/fetch-github-activity.mjs
 * generates during deployment, and draws:
 *   - profile summary + headline stats
 *   - contribution calendar (when the data includes it)
 *   - scatter plot of commits by time of day, colored by repo, with brushing
 *   - language breakdown across repos
 *   - recently active repos
 *
 * Previewing locally? Run `node scripts/fetch-github-activity.mjs` once to
 * create the data file.
 */
import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm';
import { asset, fetchJSON, el, SITE } from './global.js';

/** Colors for repos and languages (blossom/sky palette, readable in light and dark). */
const PALETTE = ['#e58fa6', '#6fa3d6', '#b58ad6', '#e9a65c', '#5fbfa8', '#d96f6f', '#8a9bb0', '#d4b44a'];
const OTHER_COLOR = '#9aa0a6';
const TOP_REPOS = 8;
const TOP_LANGUAGES = 7;

/* ------------------------------------------------------------------ */
/* Time helpers (all "time of day" values use the data's time zone)    */
/* ------------------------------------------------------------------ */

let timeParts; // set once the time zone is known

/** Hour (0–24 fraction) and weekday of a commit in the configured time zone. */
function localTime(isoDate) {
  const parts = Object.fromEntries(timeParts.formatToParts(new Date(isoDate)).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour) % 24;
  return { hourFrac: hour + Number(parts.minute) / 60, weekday: parts.weekday };
}

function periodOfDay(hour) {
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  if (hour >= 17 && hour < 21) return 'Evening';
  return 'Night';
}

/* ------------------------------------------------------------------ */
/* Sections                                                            */
/* ------------------------------------------------------------------ */

function renderProfile(profile) {
  document.getElementById('gh-profile').replaceChildren(
    el('img', { src: profile.avatar_url, alt: '' }),
    el('div', {},
      el('a', { href: profile.html_url, target: '_blank', rel: 'noopener noreferrer' }, `@${profile.login}`),
      el('p', {}, `${profile.public_repos} public repositories · ${profile.followers} followers`),
    ),
  );
}

function renderStats(activity, commits) {
  const byRepo = d3.rollups(commits, (v) => v.length, (d) => d.repo);
  const topRepo = d3.greatest(byRepo, (d) => d[1])?.[0] ?? '—';
  const topPeriod = d3.greatest(d3.rollups(commits, (v) => v.length, (d) => periodOfDay(d.hourFrac)), (d) => d[1])?.[0] ?? '—';
  const topDay = d3.greatest(d3.rollups(commits, (v) => v.length, (d) => d.weekday), (d) => d[1])?.[0] ?? '—';
  const languages = new Set(activity.repos.flatMap((r) => Object.keys(r.languages)));
  const firstYear = commits.length ? commits[0].datetime.getFullYear() : '—';

  const stats = [
    ['Commits', d3.format(',')(commits.length)],
    ['Repositories', activity.repos.length],
    ['Languages', languages.size],
    ['Coding since', firstYear],
    ['Busiest time', topPeriod],
    ['Busiest day', topDay],
    ['Most commits', topRepo],
  ];
  document.getElementById('stats').replaceChildren(
    ...stats.map(([label, value]) => el('div', {},
      el('dt', {}, label),
      // Long values (like repo names) get a smaller font so they fit the card
      el('dd', { class: String(value).length > 10 ? 'long' : null }, String(value)),
    )),
  );
}

/** GitHub-style calendar heatmap of the past year's contributions. */
function renderCalendar(calendar) {
  if (!calendar?.days?.length) return;
  document.getElementById('calendar-card').hidden = false;
  document.getElementById('calendar-summary').textContent =
    `${d3.format(',')(calendar.total)} contributions, including repositories owned by classes and teams.`;

  const cell = 12;
  const gap = 3;
  const days = calendar.days.map((d) => ({ ...d, date: new Date(`${d.date}T00:00:00`) }));
  const start = d3.timeSunday.floor(days[0].date);
  const weeks = d3.timeSunday.count(start, days.at(-1).date) + 1;
  const width = 30 + weeks * (cell + gap);
  const height = 20 + 7 * (cell + gap);
  const max = d3.max(days, (d) => d.count) || 1;
  const opacity = d3.scaleSqrt().domain([1, max]).range([0.3, 1]);

  const svg = d3.select('#calendar').append('svg')
    .attr('viewBox', `0 0 ${width} ${height}`)
    .attr('class', 'calendar')
    .style('min-width', `${width}px`)
    .attr('role', 'img')
    .attr('aria-label', 'Contribution calendar for the past year');

  svg.append('g').attr('class', 'axis')
    .selectAll('text')
    .data(['Mon', 'Wed', 'Fri'])
    .join('text')
    .attr('x', 0)
    .attr('y', (_, i) => 20 + (1 + i * 2) * (cell + gap) + cell - 2)
    .text((d) => d);

  svg.append('g').attr('class', 'axis')
    .selectAll('text')
    .data(d3.timeMonths(start, days.at(-1).date))
    .join('text')
    .attr('x', (d) => 30 + d3.timeSunday.count(start, d) * (cell + gap))
    .attr('y', 10)
    .text(d3.timeFormat('%b'));

  svg.append('g')
    .selectAll('rect')
    .data(days)
    .join('rect')
    .attr('x', (d) => 30 + d3.timeSunday.count(start, d.date) * (cell + gap))
    .attr('y', (d) => 20 + d.date.getDay() * (cell + gap))
    .attr('width', cell)
    .attr('height', cell)
    .style('fill', (d) => (d.count ? 'var(--rose)' : 'var(--border)'))
    .style('fill-opacity', (d) => (d.count ? opacity(d.count) : 0.6))
    .append('title')
    .text((d) => `${d.count} contribution${d.count === 1 ? '' : 's'} on ${d3.timeFormat('%b %-d, %Y')(d.date)}`);
}

/** Scatter plot: when (date) vs. what time of day, one dot per commit. */
function renderScatter(commits, repoColor) {
  const width = 1000;
  const height = 460;
  const margin = { top: 10, right: 10, bottom: 40, left: 50 };

  const x = d3.scaleTime()
    .domain(d3.extent(commits, (d) => d.datetime))
    .range([margin.left, width - margin.right])
    .nice();
  const y = d3.scaleLinear().domain([0, 24]).range([height - margin.bottom, margin.top]);

  const svg = d3.select('#chart').append('svg')
    .attr('viewBox', `0 0 ${width} ${height}`)
    .style('min-width', '600px')
    .attr('role', 'img')
    .attr('aria-label', 'Scatter plot of commits by date and time of day');

  svg.append('g').attr('class', 'gridlines')
    .attr('transform', `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).tickFormat('').tickSize(-(width - margin.left - margin.right)).ticks(8));

  svg.append('g').attr('class', 'axis')
    .attr('transform', `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(8));

  svg.append('g').attr('class', 'axis')
    .attr('transform', `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(8).tickFormat((h) => `${String(h % 24).padStart(2, '0')}:00`));

  // Brush goes under the dots so hovering a dot still shows its tooltip
  const brush = d3.brush()
    .extent([[margin.left, margin.top], [width - margin.right, height - margin.bottom]])
    .on('start brush end', (event) => updateSelection(event.selection));
  svg.append('g').attr('class', 'brush').call(brush);

  const tooltip = document.getElementById('commit-tooltip');
  const dots = svg.append('g').attr('class', 'dots')
    .selectAll('circle')
    .data(commits)
    .join('circle')
    .attr('cx', (d) => x(d.datetime))
    .attr('cy', (d) => y(d.hourFrac))
    .attr('r', 4.5)
    .attr('fill', (d) => repoColor(d.repo))
    .style('cursor', 'pointer')
    .on('mouseenter', (event, d) => {
      document.getElementById('commit-repo').textContent = d.repo;
      document.getElementById('commit-message').textContent = d.message;
      document.getElementById('commit-date').textContent = d.datetime.toLocaleString('en-US', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: timeParts.resolvedOptions().timeZone,
      });
      tooltip.hidden = false;
    })
    .on('mousemove', (event) => {
      tooltip.style.left = `${event.clientX + 12}px`;
      tooltip.style.top = `${event.clientY + 12}px`;
    })
    .on('mouseleave', () => { tooltip.hidden = true; })
    .on('click', (_, d) => window.open(d.url, '_blank', 'noopener'));

  function updateSelection(selection) {
    const isSelected = (d) => {
      if (!selection) return false;
      const [[x0, y0], [x1, y1]] = selection;
      const cx = x(d.datetime);
      const cy = y(d.hourFrac);
      return cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1;
    };
    dots.classed('selected', isSelected);

    const selected = commits.filter(isSelected);
    document.getElementById('selection-count').textContent =
      `${selected.length || 'No'} commit${selected.length === 1 ? '' : 's'} selected`;

    const breakdown = d3.rollups(selected, (v) => v.length, (d) => d.repo)
      .sort((a, b) => b[1] - a[1]);
    document.getElementById('repo-breakdown').replaceChildren(
      ...breakdown.flatMap(([repo, count]) => [
        el('dt', {}, repo),
        el('dd', {}, `${count} commit${count === 1 ? '' : 's'} (${d3.format('.0%')(count / selected.length)})`),
      ]),
    );
  }
}

function renderRepoLegend(topRepos, hasOther, repoColor) {
  const items = topRepos.map((name) => [name, repoColor(name)]);
  if (hasOther) items.push(['Other repositories', OTHER_COLOR]);
  document.getElementById('repo-legend').replaceChildren(
    ...items.map(([name, color]) =>
      el('li', { style: `--color:${color}` }, el('span', { class: 'swatch' }), name)),
  );
}

function renderLanguages(repos) {
  const totals = d3.rollups(
    repos.flatMap((r) => Object.entries(r.languages)),
    (v) => d3.sum(v, (d) => d[1]),
    (d) => d[0],
  ).sort((a, b) => b[1] - a[1]);
  const total = d3.sum(totals, (d) => d[1]);
  if (!total) return;

  const top = totals.slice(0, TOP_LANGUAGES);
  const rest = d3.sum(totals.slice(TOP_LANGUAGES), (d) => d[1]);
  if (rest) top.push(['Other', rest]);

  const color = (i, name) => (name === 'Other' ? OTHER_COLOR : PALETTE[i % PALETTE.length]);
  const pct = d3.format('.1%');

  document.getElementById('lang-bar').replaceChildren(
    ...top.map(([name, bytes], i) =>
      el('span', { style: `width:${(bytes / total) * 100}%;background:${color(i, name)}`, title: `${name} ${pct(bytes / total)}` })),
  );
  document.getElementById('lang-legend').replaceChildren(
    ...top.map(([name, bytes], i) =>
      el('li', { style: `--color:${color(i, name)}` }, el('span', { class: 'swatch' }), `${name} ${pct(bytes / total)}`)),
  );
}

function renderRepoList(repos) {
  const recent = [...repos].sort((a, b) => b.pushed_at.localeCompare(a.pushed_at)).slice(0, 6);
  document.getElementById('repo-list').replaceChildren(
    ...recent.map((r) => el('li', { class: 'card' },
      el('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, r.name),
      r.description ? el('p', {}, r.description) : null,
      el('p', { class: 'repo-meta' },
        [r.language, `${r.commit_count} commits`, `updated ${d3.timeFormat('%b %Y')(new Date(r.pushed_at))}`]
          .filter(Boolean).join(' · ')),
    )),
  );
}

/* ------------------------------------------------------------------ */
/* Fallback: no data file (e.g. local preview)                         */
/* ------------------------------------------------------------------ */

async function renderFallback() {
  document.getElementById('data-note').textContent =
    'Detailed activity isn\'t available right now. To preview it locally, run: node scripts/fetch-github-activity.mjs';
  try {
    const profile = await fetchJSON(`https://api.github.com/users/${SITE.githubUser}`);
    renderProfile(profile);
  } catch (error) {
    console.error(error);
  }
}

/* ------------------------------------------------------------------ */

async function init() {
  let activity;
  try {
    activity = await fetchJSON(asset('data/github-activity.json'));
  } catch (error) {
    console.warn(error.message);
    renderFallback();
    return;
  }

  timeParts = new Intl.DateTimeFormat('en-US', {
    timeZone: activity.timezone || 'America/Los_Angeles',
    hour: 'numeric', minute: 'numeric', weekday: 'long', hourCycle: 'h23',
  });

  const commits = activity.commits.map((c) => ({ ...c, datetime: new Date(c.date), ...localTime(c.date) }));

  // Give the most active repos their own color; group the rest as "Other"
  const topRepos = d3.rollups(commits, (v) => v.length, (d) => d.repo)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_REPOS)
    .map(([name]) => name);
  const repoColor = (name) => {
    const i = topRepos.indexOf(name);
    return i === -1 ? OTHER_COLOR : PALETTE[i];
  };

  renderProfile(activity.profile);
  renderStats(activity, commits);
  renderCalendar(activity.calendar);
  if (commits.length) renderScatter(commits, repoColor);
  renderRepoLegend(topRepos, activity.repos.length > TOP_REPOS, repoColor);
  renderLanguages(activity.repos);
  renderRepoList(activity.repos);

  document.getElementById('data-note').textContent =
    `Covers public repositories owned by @${activity.profile.login}. `
    + `Times shown in Pacific time. Last updated ${new Date(activity.generated_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}.`;
}

init();
