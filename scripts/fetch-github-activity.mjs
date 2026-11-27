#!/usr/bin/env node
/**
 * fetch-github-activity.mjs
 *
 * Collects account-wide GitHub activity for the Meta page and writes it to
 * data/github-activity.json. The deploy workflow runs this before every
 * deployment (and once a day), so the file never needs to be committed.
 *
 * What it collects:
 *   - public profile (avatar, followers, public repo count)
 *   - every public repo you own (forks included), with its language breakdown
 *   - every commit in those repos authored by your GitHub account
 *   - your contribution calendar for the past year (only when a token is set;
 *     this one also counts activity in repos you don't own, like class orgs)
 *
 * Run it yourself (Node 18+, no installs needed):
 *   node scripts/fetch-github-activity.mjs
 *   GITHUB_TOKEN=ghp_xxx node scripts/fetch-github-activity.mjs   # higher rate limit + calendar
 *
 * Settings (environment variables, all optional):
 *   GITHUB_USER   account to summarize          (default: Roseyroseo)
 *   GITHUB_TOKEN  token for higher rate limits  (the workflow passes its built-in token)
 *   OUTPUT        where to write the JSON        (default: data/github-activity.json)
 *   TIMEZONE      time zone for "time of day"    (default: America/Los_Angeles)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const USER = process.env.GITHUB_USER || 'Roseyroseo';
const TOKEN = process.env.GITHUB_TOKEN || '';
const OUTPUT = process.env.OUTPUT || 'data/github-activity.json';
const TIMEZONE = process.env.TIMEZONE || 'America/Los_Angeles';
const MAX_COMMIT_PAGES = 10; // up to 1,000 commits per repo

const API = 'https://api.github.com';
const headers = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': `${USER}-portfolio-meta`,
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

/** GET one API URL. Returns null for "repository is empty" (409). */
async function get(url) {
  const response = await fetch(url.startsWith('http') ? url : API + url, { headers });
  if (response.status === 409) return { data: null, next: null };
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} for ${url}\n${await response.text()}`);
  }
  // GitHub paginates with a Link header: <url>; rel="next"
  const next = response.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1] ?? null;
  return { data: await response.json(), next };
}

/** GET every page of a list endpoint. */
async function getAll(url, maxPages = Infinity) {
  const items = [];
  let pages = 0;
  while (url && pages < maxPages) {
    const { data, next } = await get(url);
    if (!data) break;
    items.push(...data);
    url = next;
    pages += 1;
  }
  return items;
}

/** Contribution calendar via GraphQL. Requires a token; returns null otherwise. */
async function getContributionCalendar() {
  if (!TOKEN) return null;
  const query = `query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
    }
  }`;
  try {
    const response = await fetch(`${API}/graphql`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { login: USER } }),
    });
    const json = await response.json();
    const calendar = json?.data?.user?.contributionsCollection?.contributionCalendar;
    if (!calendar) throw new Error(JSON.stringify(json.errors || json));
    return {
      total: calendar.totalContributions,
      days: calendar.weeks.flatMap((w) => w.contributionDays).map((d) => ({ date: d.date, count: d.contributionCount })),
    };
  } catch (error) {
    console.warn(`Skipping contribution calendar: ${error.message}`);
    return null;
  }
}

async function main() {
  console.log(`Collecting public GitHub activity for ${USER}${TOKEN ? ' (with token)' : ''}…`);

  const { data: profile } = await get(`/users/${USER}`);
  const repos = await getAll(`/users/${USER}/repos?type=owner&sort=pushed&per_page=100`);

  const repoSummaries = [];
  const commits = [];

  for (const repo of repos) {
    const repoCommits = await getAll(
      `/repos/${repo.full_name}/commits?author=${USER}&per_page=100`,
      MAX_COMMIT_PAGES,
    );
    if (!repoCommits.length) continue; // e.g. a fork you never committed to

    const { data: languages } = await get(`/repos/${repo.full_name}/languages`);

    repoSummaries.push({
      name: repo.name,
      url: repo.html_url,
      homepage: repo.homepage || null,
      description: repo.description,
      fork: repo.fork,
      language: repo.language,
      languages: languages || {},
      stars: repo.stargazers_count,
      created_at: repo.created_at,
      pushed_at: repo.pushed_at,
      commit_count: repoCommits.length,
    });

    for (const c of repoCommits) {
      commits.push({
        repo: repo.name,
        sha: c.sha.slice(0, 7),
        url: c.html_url,
        date: c.commit.author.date,
        message: c.commit.message.split('\n')[0].slice(0, 120),
      });
    }
    console.log(`  ${repo.name}: ${repoCommits.length} commits`);
  }

  const output = {
    generated_at: new Date().toISOString(),
    timezone: TIMEZONE,
    profile: {
      login: profile.login,
      name: profile.name,
      avatar_url: profile.avatar_url,
      html_url: profile.html_url,
      followers: profile.followers,
      following: profile.following,
      public_repos: profile.public_repos,
      created_at: profile.created_at,
    },
    repos: repoSummaries,
    commits: commits.sort((a, b) => a.date.localeCompare(b.date)),
    calendar: await getContributionCalendar(),
  };

  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, JSON.stringify(output));
  console.log(`Wrote ${OUTPUT}: ${repoSummaries.length} repos, ${commits.length} commits.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
