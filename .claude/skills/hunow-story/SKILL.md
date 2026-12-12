---
name: hunow-story
description: Research, write and save a story (article/guide) for HU NOW, the Hull city magazine at hunow.co.uk. Use whenever the user asks to write, create, draft, add or publish a story, article, guide, "best of" list, news piece or explainer for HU NOW or "the site", even if they only give a topic ("do a piece on Hull's Christmas markets"). Covers fact-checking, house style, categories and URLs, real Hull photos with credits, internal links, SEO fields, saving as a draft, publishing and search-engine pings.
---

# Create a HU NOW story

HU NOW is an independent magazine for Hull and East Yorkshire. Readers come to it for
practical, trustworthy local answers: what's on, where to go, what it costs and when it's open.
A story is only worth publishing if every fact in it is checked and it answers the reader's
real questions better than a quick Google search.

Stories live in the Postgres `articles` table (`id`, `data` jsonb, plus `created_at` and `updated_at`)
and render on the site straight away. There's no build step for content.

## Workflow

1. **Pin down the brief.** Topic, angle and who it's for. If the user gives only a topic, choose the
   most useful search-led angle (for example "Hull Christmas Market 2026: dates, opening times and what's on")
   and say what you picked. Check the story doesn't already exist:
   `select data->>'slug', data->>'title' from articles where data->>'title' ilike '%keyword%'`.
   If it does, update that story instead of writing a duplicate.
2. **Research from primary sources.** Use official sites: venues, the council, clubs, organisers and
   menus. Note the date of each source. Every date, time, price, address and opening hour must come
   from a source you actually read in this session. If you can't confirm a detail, leave it out or
   say "check with the venue". Never fill gaps with plausible-sounding facts. Projected dates are
   reported as projections ("the council expects…").
3. **Write** in the house style below.
4. **Pick a cover photo** (see Images) and confirm it exists.
5. **Write the story JSON** in the scratchpad (fields below).
6. **Save it as a draft** with the script. Publish only when the user has asked to publish or go live
   in this conversation. Publishing makes it public at once.
   ```bash
   set -a && source .env && set +a
   bun .claude/skills/hunow-story/scripts/publish-story.ts /path/to/story.json            # draft
   bun .claude/skills/hunow-story/scripts/publish-story.ts /path/to/story.json --publish  # live + search ping
   ```
   The script refuses to save if anything required is missing, the slug clashes, the photo is
   missing or too small, or a Wikimedia photo has no credit. Fix what it reports and run it again.
7. **Link it in.** If the story covers places that have listings, add the story's id to each
   listing's `relatedArticleIds` (keep any ids already there):
   ```sql
   update listings set data = jsonb_set(data, '{relatedArticleIds}',
     coalesce(data->'relatedArticleIds','[]'::jsonb) || to_jsonb('article-<slug>'::text)), updated_at = now()
   where data->>'slug' = any(array['place-slug-1','place-slug-2'])
     and not coalesce(data->'relatedArticleIds','[]'::jsonb) ? 'article-<slug>'
   ```
8. **Check it.** Once it's published, wait about 2 minutes for the cache, then fetch the live URL. Confirm
   the title, the cover photo and the internal links all work. Report the URL to the user,
   along with anything you couldn't verify.

## House style

- **British English**, with plain and friendly wording. Speak to the reader as "you". Use short paragraphs of 2–4 sentences.
- **Open with the answer.** The first paragraph says what, where and when in concrete terms. No scene-setting
  fluff, no "Hull is a vibrant city…".
- **Use `<h2>` headings phrased as the questions people search for:** "When is it?", "How much are tickets?",
  "Where is it and how do I get there?", "Is it dog-friendly?". Use `<h3>` only inside a section,
  for example one per venue in a "best of" list.
- **Give exact details:** full dates with the day ("Thursday 10 December 2026"), 24-hour or am/pm times
  (be consistent within the piece), prices with £, and full addresses with postcode.
- **Be honest.** No hype words ("iconic", "must-visit", "hidden gem" unless it really is one),
  no invented quotes and no fake reviews. If something is a projection, rumour or unconfirmed, say so.
- **"Best of" lists:** for each pick, say why it made the list, what to order or see, the price
  level, the address, and a link to its HU NOW listing if one exists.
- **End with a source link** to the official page ("Check performances and book with Hull Truck
  Theatre"). Link primary sources inline where you use them.
- **Length:** 400–1,000 words for most pieces. Guides can be longer if every section earns its place.
- **Titles:** put the main search phrase first, plus a practical hook. Under about 65 characters.
  Add the year only if the content is genuinely for that year. The site flags titles naming a past year.

### HTML rules (the site sanitises content)
Allowed tags: `p h2 h3 a strong em b i ul ol li blockquote img br hr span div abbr code`.
No `<h1>` (the title is the h1), and no scripts, iframes, forms or styles. Write internal links as
root-relative paths (`/places/hull-truck-theatre`). External links are plain `<a href="https://…">`.
Inline images:
`<div><img src="…" alt="…" loading="lazy" width="1200" height="800" /></div>` followed by a
`<p>` caption that includes the credit.

### Internal links (2–5 per story)
- **Places:** `/places/<slug>`. Look up slugs with `select data->>'slug', data->>'name' from listings where data->>'name' ilike '%…%'`.
- **Other stories:** use their real path. That's `/<subcategory>/<slug>` if the story has a subcategory,
  otherwise `/stories/<slug>`.
- **Hubs:** `/whats-on`, `/places`, `/areas/<area-slug>`, `/eat`, `/things-to-do`, and fixture pages such as
  `/hull-city-fixtures`, `/hull-kr-fixtures`, `/hull-fc-fixtures`, `/hull-seahawks-fixtures` and `/hull-jets-fixtures`.

## Story fields (JSON)

```json
{
  "slug": "hull-christmas-market-2026",
  "title": "Hull Christmas Market 2026: Dates, Opening Times and What's On",
  "excerpt": "One or two sentences, 70–160 characters, that answer the headline. Shown on cards and in Google.",
  "content": "<p>…</p><h2>…</h2><p>…</p>",
  "category": "Guides",
  "subcategory": "events",
  "section": "whats-on",
  "tags": ["Christmas in Hull", "Queen Victoria Square", "Markets"],
  "featuredImage": "https://upload.wikimedia.org/wikipedia/commons/9/9a/File_name.jpg",
  "featuredImageAlt": "What the photo actually shows, in plain words",
  "imageCredit": "Photographer / CC BY-SA 4.0",
  "imageCreditUrl": "https://commons.wikimedia.org/wiki/File:File_name.jpg",
  "seo": { "title": "Optional, if it differs from the headline", "description": "Optional meta description" },
  "verifiedDate": "9 December 2026",
  "verifiedNote": "Dates and prices checked with the organiser's website.",
  "priceCheck": "Optional one-line price summary",
  "honestVerdict": { "theGood": "…", "theCatch": "…", "proTip": "…" }
}
```

- `author` defaults to "Callum MacInnes". `id` defaults to `article-<slug>`. The script also
  sets `status`, `publishedAt` and `readingMinutes`.
- `verifiedDate`, `verifiedNote`, `priceCheck` and `honestVerdict` appear in a "Story notes" box. Use them
  for food, venue and event guides when you have real, checked details. Otherwise leave them out.
- `isFeatured: true` only if the user asks. It promotes the story on the homepage.

### Category, subcategory and section → URL
`subcategory` sets the URL (`/<subcategory>/<slug>`) and which hub page lists the story.
Never use `events`: `/events/<slug>` is the address used for event listings, so a story there would 404.
Without one, the story lives at `/stories/<slug>`. Choose the best fit:

| Story is about | category | subcategory | section |
|---|---|---|---|
| Event, festival, show, what's-on guide | Guides or Events | guides | whats-on |
| Theatre, galleries, exhibitions | Culture | arts | whats-on |
| Gigs, music | Culture | music | whats-on |
| Sport, matches | Sport | sport | whats-on |
| Restaurants | Eat & Drink | restaurants | food-and-drink |
| Cafés, breakfast, coffee | Eat & Drink | cafes | food-and-drink |
| Lunch, brunch | Eat & Drink | lunch | food-and-drink |
| Bars / pubs | Eat & Drink | bars / pubs | food-and-drink |
| Takeaways | Eat & Drink | takeaways | food-and-drink |
| Days out, family | Guides | days-out / family | things-to-do |
| Parks, walks, outdoors | Outdoors | outdoors | things-to-do |
| Shops, shopping | Shopping | shopping | things-to-do |
| Local news, council, regeneration | Guides | everyday-life | community |
| History, heritage | Culture | history | community |
| Travel, getting around | Guides | travel | community |
| Independent business profile | Independent Business | business | community |
| Interviews | Interviews | arts (or the topic's subcategory) | whats-on |
| General evergreen guide | Guides | guides | things-to-do |

Allowed `category` values: Culture, Eat & Drink, Events, Guides, Hidden Gems, Independent Business,
Interviews, Outdoors, Shopping, Sport, Stories.

## Images

Every story needs a real, relevant cover photo. The site flags stories without one, and they look broken on the homepage.

1. **Use the user's own photos first.** Put them in `public/images/<topic>/`, resized to about 1600px wide
   and under 400 KB (`sips -Z 1600 -s formatOptions 75 in.jpg --out out.jpg`). Reference them as
   `/images/<topic>/<file>.jpg`. These ship with the next deploy, so tell the user a push is needed.
2. **Wikimedia Commons** is the usual source (the site never loads from Wikimedia: the publish script copies the cover into `public/img/` as 500px and 1280px WebP files and saves that path, then commits and pushes just those two files itself; the cover appears live about 2 minutes later, once Vercel deploys) for Hull places and events. Search with the API (from Python,
   not curl, to keep quoting simple):
   `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrsearch=<query>&prop=imageinfo&iiprop=url|size|extmetadata&iiextmetadatafilter=LicenseShortName|Artist`.
   Choose a landscape photo at least 1200px wide that shows the actual subject. Prefer recent photos
   (Hullian111, HJ Mitchell, Bernard Sharp and Ian S have good Hull coverage). Use the
   **original URL** `https://upload.wikimedia.org/wikipedia/commons/x/xx/File.jpg`, with no `?utm…` query and no `/thumb/`. The site makes
   thumbnails itself. Set `imageCredit` to "Artist / Licence" and `imageCreditUrl` to the file page.
3. **Venue or organiser press images** are OK for event and venue stories if you credit them
   (`imageCredit: "Hull Truck Theatre"` plus the page URL).
4. Avoid generic stock photos. Use Unsplash only as a last resort, and tell the user so they can replace it.
5. Don't reuse another story's cover. Check with
   `select data->>'slug' from articles where data->>'featuredImage' = '<image url>'`.
6. upload.wikimedia.org rate-limits direct checks with HTTP 429. Confirm files through the Commons
   API, as the script does, not by requesting the image.

## After saving

- **Draft:** give the user the admin link (`/admin/articles`) and the future URL. Say it isn't live yet.
- **Published:** give the live URL, note that search engines were pinged, and list any facts the user
  should double-check. If you added local images, say they need a commit and push to appear.
