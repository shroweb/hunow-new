// Save a HU NOW story from a JSON file, as a draft (default) or published.
//
//   set -a && source .env && set +a
//   bun .claude/skills/hunow-story/scripts/publish-story.ts <story.json>            # save as draft
//   bun .claude/skills/hunow-story/scripts/publish-story.ts <story.json> --publish  # publish + ping search engines
//
// Run from the repo root. The JSON holds Article fields (see SKILL.md). The script
// checks the story, refuses to overwrite a different story with the same slug,
// confirms the cover photo exists, then inserts or updates it.
import { existsSync } from "node:fs";

const [file, flag] = process.argv.slice(2);
if (!file) throw new Error("Usage: publish-story.ts <story.json> [--publish]");
const publish = flag === "--publish";
const story = JSON.parse(await Bun.file(file).text());

// ---------- checks ----------
const problems: string[] = [];
const need = ["title", "slug", "excerpt", "content", "category", "featuredImage", "featuredImageAlt"];
for (const key of need) if (!String(story[key] ?? "").trim()) problems.push(`missing ${key}`);
if (["events", "places", "areas", "admin", "c"].includes(story.subcategory)) problems.push(`subcategory "${story.subcategory}" clashes with a site route; use "guides" for event stories`);
if (story.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(story.slug)) problems.push("slug must be lowercase-words-with-hyphens");
const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const words = plain(story.content ?? "").split(" ").filter(Boolean).length;
if (words < 250) problems.push(`content is only ${words} words (aim for 400+)`);
const excerptLen = plain(story.excerpt ?? "").length;
if (excerptLen < 70 || excerptLen > 170) problems.push(`excerpt is ${excerptLen} characters (aim for 70–160)`);
if (/<h1[\s>]/i.test(story.content ?? "")) problems.push("content must not contain <h1> (the page title is the h1)");
if (/<(script|iframe|style|form)\b/i.test(story.content ?? "")) problems.push("content contains tags the site strips (script/iframe/style/form)");
if (/wikimedia|wikipedia|geograph/i.test(story.featuredImage ?? "") && !story.imageCredit) problems.push("Wikimedia/Geograph photo needs imageCredit + imageCreditUrl");
if (/[?&]utm_/.test(story.featuredImage ?? "")) problems.push("strip the ?utm_… query from featuredImage");
if (/\/thumb\//.test(story.featuredImage ?? "")) problems.push("use the original upload.wikimedia.org/…/commons/x/xx/File.jpg URL, not a /thumb/ URL");
const thisYear = new Date().getFullYear();
for (const y of (story.title ?? "").match(/\b20\d\d\b/g) ?? []) if (+y < thisYear && +y >= thisYear - 2) problems.push(`title mentions ${y}; is that still current?`);

// Cover photo must exist
const img: string = story.featuredImage ?? "";
if (img.startsWith("/")) {
  if (!existsSync(`public${img}`)) problems.push(`local image public${img} not found`);
} else if (/upload\.wikimedia\.org/.test(img)) {
  // Ask the Commons API (upload.wikimedia.org rate-limits HEAD checks)
  const name = decodeURIComponent(img.split("/").pop()!);
  const res = await fetch(
    "https://commons.wikimedia.org/w/api.php?" +
      new URLSearchParams({ action: "query", format: "json", titles: `File:${name}`, prop: "imageinfo", iiprop: "url|size" }),
    { headers: { "User-Agent": "HUNOWStoryTool/1.0" } },
  ).then((r) => r.json());
  const info = (Object.values(res.query.pages)[0] as any)?.imageinfo?.[0];
  if (!info) problems.push(`Commons file not found: ${name}`);
  else {
    if (info.url.split("?")[0] !== img) problems.push(`featuredImage should be exactly ${info.url.split("?")[0]}`);
    if (info.width < 1000) problems.push(`cover photo is only ${info.width}px wide (aim for 1200+)`);
  }
} else if (img) {
  const res = await fetch(img, { method: "HEAD" }).catch(() => null);
  if (!res?.ok) problems.push(`cover photo did not load (${res?.status ?? "network error"})`);
}

if (problems.length) {
  console.error("Not saved. Fix these first:\n- " + problems.join("\n- "));
  process.exit(1);
}

// ---------- self-host Wikimedia covers ----------
// The site serves its own copies (public/img, a 500px phone size and a 1280px desktop size):
// Wikimedia is slow for phones. The credit stays pointing at the Commons file page.
let hostedNote = "";
if (/upload\.wikimedia\.org/.test(story.featuredImage ?? "")) {
  const { createHash } = await import("node:crypto");
  const src: string = story.featuredImage;
  const file = src.split("/").pop()!;
  const name =
    decodeURIComponent(file).replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) +
    "-" + createHash("md5").update(src).digest("hex").slice(0, 6);
  const raw = `/tmp/hunow-cover-${name}`;
  const thumb = src.replace("/wikipedia/commons/", "/wikipedia/commons/thumb/") + `/1920px-${file}`;
  const curl = (url: string) =>
    Bun.spawnSync(["curl", "-s", "-L", "-A", "HUNOW-image-copy/1.0", "-o", raw, "-w", "%{http_code}", url]).stdout.toString();
  if (curl(thumb) !== "200" && curl(src) !== "200") {
    console.error("Not saved: could not download the cover photo from Wikimedia. Try again in a minute.");
    process.exit(1);
  }
  for (const w of [500, 800, 1280]) {
    const r = Bun.spawnSync(["cwebp", "-quiet", "-q", "72", "-resize", String(w), "0", "-metadata", "none", raw, "-o", `public/img/${name}-${w}.webp`]);
    if (r.exitCode) {
      console.error("Not saved: cwebp could not convert the cover photo (brew install webp).");
      process.exit(1);
    }
  }
  story.featuredImage = `/img/${name}-1280.webp`;
  hostedNote = name;
}

// ---------- save ----------
const pg = (await import(`${process.cwd()}/node_modules/pg/lib/index.js`)).default;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const id = story.id ?? `article-${story.slug}`;
const clash = (
  await pool.query(`select id from articles where (data->>'slug' = $1 or id = $2) and id <> $2`, [story.slug, id])
).rows[0];
if (clash) {
  await pool.end();
  console.error(`Not saved: slug "${story.slug}" already belongs to article ${clash.id}. Pick another slug.`);
  process.exit(1);
}
const existing = (await pool.query(`select data from articles where id = $1`, [id])).rows[0]?.data;
const now = new Date().toISOString();
const article = {
  author: "Callum MacInnes",
  tags: [],
  isFeatured: false,
  isSponsored: false,
  ...existing,
  ...story,
  id,
  status: publish ? "published" : story.status === "scheduled" ? "scheduled" : "draft",
  publishedAt: publish ? (existing?.status === "published" ? existing.publishedAt : now) : (existing?.publishedAt ?? now),
  readingMinutes: Math.max(1, Math.round(words / 220)),
};
await pool.query(
  `insert into articles (id, data) values ($1, $2::jsonb)
   on conflict (id) do update set data = excluded.data, updated_at = now()`,
  [id, JSON.stringify(article)],
);
await pool.end();

const path = article.subcategory ? `/${article.subcategory}/${article.slug}` : `/stories/${article.slug}`;
console.log(`${existing ? "Updated" : "Created"} ${article.status} story: https://www.hunow.co.uk${path}`);
console.log(`Edit in admin: https://www.hunow.co.uk/admin/articles`);

if (publish) {
  const { notifySearchEnginesSafe } = await import(`${process.cwd()}/src/lib/search-indexing.server.ts`);
  await notifySearchEnginesSafe([path]);
  console.log("Search engines notified.");
}
if (hostedNote) {
  // Ship the cover: commit only these two files and push, so Vercel deploys them (about 2 minutes)
  const files = [500, 800, 1280].map((w) => `public/img/${hostedNote}-${w}.webp`);
  const git = (...a: string[]) => Bun.spawnSync(["git", ...a], { stderr: "pipe" });
  git("add", ...files);
  const c = git("commit", "-m", `Cover photo for ${story.slug}`, "--", ...files);
  const p = c.exitCode ? c : git("push");
  console.log(
    p.exitCode
      ? `Cover saved but NOT pushed (${p.stderr.toString().trim().split("\n").pop()}). Run: git add ${files.join(" ")} && git commit -m "Cover photo" && git push`
      : `Cover photo committed and pushed; it appears on the live site once Vercel finishes deploying (about 2 minutes).`,
  );
}
process.exit(0);
