// Usage: set -a && source .env && set +a && bun scripts/cinema/set-showtimes.ts <file.json>
// File: { "cinema": "vue-hull", "days": [{ "date": "YYYY-MM-DD", "films": [{ "title": "...", "formats": [{ "format": "Standard", "times": ["12:45"] }] }] }] }
// Days in the file replace the same dates already saved; older dates are dropped.
const pg = (await import(`${process.cwd()}/node_modules/pg/lib/index.js`)).default;
const input = await Bun.file(process.argv[2]).json();
const problems: string[] = [];
if (!input.cinema) problems.push("cinema missing");
for (const d of input.days ?? []) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) problems.push(`bad date ${d.date}`);
  for (const f of d.films ?? []) for (const fm of f.formats ?? []) for (const t of fm.times)
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) problems.push(`bad time ${t} for ${f.title}`);
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
// Posters from TMDB (free key in TMDB_API_KEY). Reuses posters already saved for the same title.
const knownPosters = new Map<string, string>();
// Re-releases are listed as e.g. "Dune: Part Two Reissue (2026)" or "... 80th Anniversary": search the original title
function searchTitle(title: string) {
  return title
    .replace(/\s*\(\d{4}\)\s*$/, "")
    .replace(/\s+(reissue|re-release|\d+(st|nd|rd|th) anniversary)$/i, "")
    .trim();
}
async function tmdbPoster(rawTitle: string): Promise<string | undefined> {
  const title = searchTitle(rawTitle);
  const reissue = title !== rawTitle;
  const key = process.env.TMDB_API_KEY;
  if (!key) return undefined;
  const url = `https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(title)}&region=GB&language=en-GB`;
  const res = await fetch(url, { headers: key.length > 40 ? { Authorization: `Bearer ${key}` } : {} , signal: AbortSignal.timeout(10000) }).catch(() => null);
  const finalRes = res?.ok ? res : await fetch(`${url}&api_key=${key}`).catch(() => null);
  if (!finalRes?.ok) return undefined;
  const data = await finalRes.json();
  const year = new Date().getFullYear();
  const hits = (data.results ?? []).filter((r: any) => r.poster_path);
  const best = reissue ? hits[0] : hits.find((r: any) => Number((r.release_date || "0").slice(0, 4)) >= year - 1) ?? hits[0];
  return best ? `https://image.tmdb.org/t/p/w342${best.poster_path}` : undefined;
}
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await pool.query("create table if not exists cinema_showtimes (cinema text primary key, data jsonb not null, updated_at timestamptz not null default now())");
const old = (await pool.query("select data from cinema_showtimes where cinema = $1", [input.cinema])).rows[0]?.data;
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const byDate = new Map<string, unknown>();
for (const d of old?.days ?? []) if (d.date >= today) byDate.set(d.date, d);
for (const d of byDate.values() as any) for (const f of d.films) if (f.posterUrl) knownPosters.set(f.title.toLowerCase(), f.posterUrl);
const missingPosters: string[] = [];
for (const d of input.days) {
  for (const f of d.films) {
    const k = f.title.toLowerCase();
    if (!f.posterUrl && !knownPosters.has(k)) {
      const p = await tmdbPoster(f.title);
      if (p) knownPosters.set(k, p);
    }
    f.posterUrl = f.posterUrl || knownPosters.get(k);
    if (!f.posterUrl) missingPosters.push(f.title);
  }
  byDate.set(d.date, d);
}
const days = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, d]) => d);
await pool.query(
  "insert into cinema_showtimes (cinema, data, updated_at) values ($1, $2, now()) on conflict (cinema) do update set data = excluded.data, updated_at = now()",
  [input.cinema, { cinema: input.cinema, days }],
);
await pool.end();
if (missingPosters.length) console.log(`No poster for: ${[...new Set(missingPosters)].join(", ")}${process.env.TMDB_API_KEY ? "" : " (TMDB_API_KEY not set)"}`);
console.log(`Saved ${input.cinema}: ${days.map((d: any) => `${d.date} (${d.films.length} films)`).join(", ")}`);
