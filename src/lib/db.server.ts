import { EAT_DRINK_CATEGORIES, pickNearbyEatDrink } from "./nearby";
import process from "node:process";
import crypto from "node:crypto";
import pg from "pg";

import {
  seedAds,
  seedArticles,
  seedEvents,
  seedListings,
  seedMedia,
  seedOffers,
  seedSubmissions,
} from "@/data/seed";
import type { AdPlacement, Submission } from "@/types";
import type { AppStore } from "./store";
import { createAnnualSuccessor } from "./annual-events";

type CollectionName = Exclude<keyof AppStore, "newsletter">;
type StoredRecord = { id: string };

const { Pool } = pg;

const tables = {
  articles: "articles",
  events: "events",
  listings: "listings",
  offers: "offers",
  submissions: "submissions",
  ads: "ads",
  media: "media",
  collections: "collections",
} as const satisfies Record<CollectionName, string>;

const collections = Object.keys(tables) as CollectionName[];

const fallbackStore: AppStore = {
  articles: seedArticles,
  events: seedEvents,
  listings: seedListings,
  offers: seedOffers,
  submissions: seedSubmissions,
  ads: seedAds,
  media: seedMedia,
  collections: [],
  newsletter: [],
};

const emptyFallbackStore: AppStore = {
  articles: [],
  events: [],
  listings: [],
  offers: [],
  submissions: [],
  ads: [],
  media: [],
  collections: [],
  newsletter: [],
};

let pool: pg.Pool | undefined;
let schemaReady: Promise<void> | undefined;
let seedReady: Promise<void> | undefined;

function shouldSeedDemoContent() {
  if (process.env.HUNOW_ENABLE_DEMO_SEED === "true") return true;
  if (process.env.HUNOW_ENABLE_DEMO_SEED === "false") return false;
  return process.env.NODE_ENV !== "production" && process.env.VERCEL_ENV !== "production";
}

function getDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env and start Docker Postgres.",
    );
  }
  return databaseUrl;
}

export function getPool() {
  if (!pool) {
    const databaseUrl = getDatabaseUrl();
    const isRemote = !databaseUrl.includes("localhost") && !databaseUrl.includes("127.0.0.1");
    pool = new Pool({
      connectionString: databaseUrl,
      max: process.env.VERCEL ? 3 : 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: isRemote ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pool;
}

const SCHEMA_SQL = `
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create table if not exists articles (
  id text primary key,
  data jsonb not null,
  status text generated always as (data->>'status') stored,
  slug text generated always as (data->>'slug') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists events (
  id text primary key,
  data jsonb not null,
  status text generated always as (data->>'status') stored,
  slug text generated always as (data->>'slug') stored,
  start_date text generated always as (data->>'startDate') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists deleted_events (
  id text primary key,
  title text,
  start_date text,
  slug text,
  ticket_url text,
  deleted_at timestamptz not null default now()
);
create table if not exists listings (
  id text primary key,
  data jsonb not null,
  slug text generated always as (data->>'slug') stored,
  category text generated always as (data->>'category') stored,
  area text generated always as (data->>'area') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists offers (
  id text primary key,
  data jsonb not null,
  listing_id text generated always as (data->>'listingId') stored,
  status text generated always as (data->>'status') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists submissions (
  id text primary key,
  data jsonb not null,
  status text generated always as (data->>'status') stored,
  submission_type text generated always as (data->>'type') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists ads (
  id text primary key,
  data jsonb not null,
  status text generated always as (data->>'status') stored,
  placement text generated always as (data->>'placement') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists media (
  id text primary key,
  data jsonb not null,
  url text generated always as (data->>'url') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists collections (
  id text primary key,
  data jsonb not null,
  slug text generated always as (data->>'slug') stored,
  status text generated always as (data->>'status') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists newsletter_subscribers (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table newsletter_subscribers add column if not exists unsubscribe_token text;
alter table newsletter_subscribers add column if not exists segments jsonb not null default '["all"]'::jsonb;
create unique index if not exists newsletter_unsubscribe_token_idx on newsletter_subscribers (unsubscribe_token) where unsubscribe_token is not null;
create table if not exists newsletter_campaigns (
  id text primary key,
  subject text not null,
  intro text not null,
  segment text not null default 'all',
  selected jsonb not null,
  html text not null,
  plain_text text not null,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sent', 'failed')),
  scheduled_for timestamptz,
  recipient_count integer not null default 0,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists newsletter_campaigns_status_idx on newsletter_campaigns (status);
create index if not exists newsletter_campaigns_created_at_idx on newsletter_campaigns (created_at);
create table if not exists users (
  id text primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists sessions (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists reviews (
  id text primary key,
  listing_id text not null,
  user_id text not null references users(id) on delete cascade,
  user_name text not null,
  rating integer not null check (rating between 1 and 5),
  body text,
  created_at timestamptz not null default now(),
  unique(listing_id, user_id)
);
create table if not exists password_reset_tokens (
  token text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists ad_events (
  id bigserial primary key,
  ad_id text not null references ads(id) on delete cascade,
  event_type text not null check (event_type in ('impression', 'click')),
  occurred_at timestamptz not null default now()
);
create table if not exists app_records (
  collection text not null,
  id text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
create table if not exists saved_items (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  kind text not null,
  item_id text not null,
  slug text not null,
  title text not null,
  subcategory text,
  saved_at timestamptz not null default now(),
  unique(user_id, kind, item_id)
);
create index if not exists articles_slug_idx on articles (slug);
create index if not exists articles_status_idx on articles (status);
create index if not exists articles_search_idx on articles using gin (
  to_tsvector('english',
    coalesce(data->>'title', '') || ' ' ||
    coalesce(data->>'excerpt', '') || ' ' ||
    coalesce(data->>'category', '') || ' ' ||
    coalesce(data->>'subcategory', '') || ' ' ||
    coalesce(data->>'tags', '')
  )
);
create index if not exists events_slug_idx on events (slug);
create index if not exists events_status_idx on events (status);
create index if not exists events_search_idx on events using gin (
  to_tsvector('english',
    coalesce(data->>'title', '') || ' ' ||
    coalesce(data->>'description', '') || ' ' ||
    coalesce(data->>'category', '') || ' ' ||
    coalesce(data->>'locationName', '') || ' ' ||
    coalesce(data->>'address', '')
  )
);
create index if not exists listings_slug_idx on listings (slug);
create index if not exists listings_search_idx on listings using gin (
  to_tsvector('english',
    coalesce(data->>'name', '') || ' ' ||
    coalesce(data->>'description', '') || ' ' ||
    coalesce(data->>'category', '') || ' ' ||
    coalesce(data->>'area', '') || ' ' ||
    coalesce(data->>'tags', '')
  )
);
create index if not exists offers_listing_id_idx on offers (listing_id);
create index if not exists offers_status_idx on offers (status);
create index if not exists offers_search_idx on offers using gin (
  to_tsvector('english',
    coalesce(data->>'title', '') || ' ' ||
    coalesce(data->>'businessName', '') || ' ' ||
    coalesce(data->>'description', '') || ' ' ||
    coalesce(data->>'category', '')
  )
);
create index if not exists submissions_status_idx on submissions (status);
create index if not exists ads_status_idx on ads (status);
create index if not exists media_url_idx on media (url);
create index if not exists users_email_idx on users (email);
create index if not exists sessions_user_id_idx on sessions (user_id);
create index if not exists sessions_expires_at_idx on sessions (expires_at);
create index if not exists ad_events_ad_id_idx on ad_events (ad_id);
create index if not exists app_records_collection_idx on app_records (collection);
create index if not exists saved_items_user_id_idx on saved_items (user_id);
create index if not exists password_reset_tokens_user_id_idx on password_reset_tokens (user_id);
create index if not exists collections_slug_idx on collections (slug);
create index if not exists collections_status_idx on collections (status);
drop trigger if exists articles_set_updated_at on articles;
create trigger articles_set_updated_at before update on articles for each row execute function set_updated_at();
drop trigger if exists events_set_updated_at on events;
create trigger events_set_updated_at before update on events for each row execute function set_updated_at();
drop trigger if exists listings_set_updated_at on listings;
create trigger listings_set_updated_at before update on listings for each row execute function set_updated_at();
drop trigger if exists offers_set_updated_at on offers;
create trigger offers_set_updated_at before update on offers for each row execute function set_updated_at();
drop trigger if exists submissions_set_updated_at on submissions;
create trigger submissions_set_updated_at before update on submissions for each row execute function set_updated_at();
drop trigger if exists ads_set_updated_at on ads;
create trigger ads_set_updated_at before update on ads for each row execute function set_updated_at();
drop trigger if exists media_set_updated_at on media;
create trigger media_set_updated_at before update on media for each row execute function set_updated_at();
drop trigger if exists collections_set_updated_at on collections;
create trigger collections_set_updated_at before update on collections for each row execute function set_updated_at();
drop trigger if exists users_set_updated_at on users;
create trigger users_set_updated_at before update on users for each row execute function set_updated_at();
drop trigger if exists app_records_set_updated_at on app_records;
create trigger app_records_set_updated_at before update on app_records for each row execute function set_updated_at();
drop trigger if exists newsletter_campaigns_set_updated_at on newsletter_campaigns;
create trigger newsletter_campaigns_set_updated_at before update on newsletter_campaigns for each row execute function set_updated_at();

create table if not exists redirects (
  id text primary key,
  from_path text not null unique,
  to_path text not null,
  permanent boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists redirects_from_path_idx on redirects (from_path);

create table if not exists cinema_showtimes (
  cinema text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists taxonomy (
  key text primary key,
  items jsonb not null default '[]'
);

create table if not exists article_comments (
  id text primary key,
  article_id text not null,
  author_name text not null,
  author_email text not null,
  body text not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists article_comments_article_id_idx on article_comments (article_id);
create index if not exists article_comments_approved_idx on article_comments (approved);

create table if not exists site_settings (
  key text primary key,
  value text not null default ''
);

create table if not exists listing_claims (
  id text primary key,
  listing_id text not null,
  user_id text not null references users(id) on delete cascade,
  message text,
  proof_url text,
  admin_note text,
  decided_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table listing_claims add column if not exists proof_url text;
alter table listing_claims add column if not exists admin_note text;
alter table listing_claims add column if not exists decided_at timestamptz;
create index if not exists listing_claims_status_idx on listing_claims (status);
create index if not exists listing_claims_listing_id_idx on listing_claims (listing_id);

create table if not exists site_analytics (
  id bigserial primary key,
  event_type text not null,
  path text,
  label text,
  created_at timestamptz not null default now()
);
create index if not exists site_analytics_event_type_idx on site_analytics (event_type);
create index if not exists site_analytics_created_at_idx on site_analytics (created_at);
-- An anonymous daily id (a hash that changes every day) and where a visit came from
alter table site_analytics add column if not exists visitor text;
create table if not exists listing_invites (
  id text primary key,
  token_hash text not null unique,
  listing_id text not null,
  email text not null,
  name text,
  invited_by text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_user_id text,
  revoked_at timestamptz
);
create index if not exists listing_invites_listing_idx on listing_invites (listing_id);
alter table site_analytics add column if not exists referrer text;
create index if not exists site_analytics_visitor_idx on site_analytics (visitor, created_at);

create table if not exists db_initialized (
  initialized_at timestamptz not null default now()
);

create table if not exists polls (
  id text primary key,
  question text not null,
  options jsonb not null default '[]',
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists polls_status_idx on polls (status);

create table if not exists area_guides (
  area_key text primary key,
  intro text not null default '',
  featured_image text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists listing_updates (
  id text primary key,
  listing_id text not null,
  user_id text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists listing_updates_listing_id_idx on listing_updates (listing_id);

alter table users add column if not exists avatar_url text;
alter table users add column if not exists bio text not null default '';

create table if not exists rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
create index if not exists rate_limits_window_start_idx on rate_limits (window_start);

alter table users add column if not exists app_role text not null default 'customer' check (app_role in ('customer', 'business'));

create table if not exists loyalty_cards (
  id text primary key,
  user_id text not null unique references users(id) on delete cascade,
  qr_token text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_cards_user_id_idx on loyalty_cards (user_id);
create index if not exists loyalty_cards_qr_token_idx on loyalty_cards (qr_token);

create table if not exists loyalty_points (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  offer_id text,
  listing_id text,
  points integer not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_points_user_id_idx on loyalty_points (user_id);
create index if not exists loyalty_points_created_at_idx on loyalty_points (created_at desc);

create table if not exists app_redemptions (
  id text primary key,
  card_id text not null references loyalty_cards(id) on delete cascade,
  offer_id text not null,
  listing_id text,
  redeemed_by text not null references users(id),
  redeemed_at timestamptz not null default now()
);
alter table app_redemptions add column if not exists method text not null default 'qr';
alter table app_redemptions add column if not exists customer_name text;
create index if not exists app_redemptions_card_id_idx on app_redemptions (card_id);
create index if not exists app_redemptions_offer_id_idx on app_redemptions (offer_id);
create index if not exists app_redemptions_redeemed_at_idx on app_redemptions (redeemed_at desc);

create table if not exists redemption_codes (
  id text primary key,
  code text not null,
  card_id text not null references loyalty_cards(id) on delete cascade,
  offer_id text not null,
  listing_id text,
  expires_at timestamptz not null,
  used_at timestamptz
);
create unique index if not exists redemption_codes_code_idx on redemption_codes (code) where used_at is null;
create index if not exists redemption_codes_card_id_idx on redemption_codes (card_id);
create index if not exists redemption_codes_expires_at_idx on redemption_codes (expires_at);

create table if not exists app_push_subscriptions (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  token text not null unique,
  platform text,
  permission_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists app_push_subscriptions_user_id_idx on app_push_subscriptions (user_id);

create table if not exists web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text references users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  segments text[] not null default '{all}',
  created_at timestamptz not null default now()
);
create index if not exists web_push_subscriptions_user_id_idx on web_push_subscriptions (user_id);

create table if not exists authors (
  id text primary key,
  data jsonb not null,
  slug text generated always as (data->>'slug') stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists authors_slug_idx on authors (slug);
`;

export async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const client = await getPool().connect();
      try {
        await client.query("begin");
        // Vercel can start several function instances at once. PostgreSQL's
        // IF NOT EXISTS DDL is not safe when those instances alter the same
        // catalogue tuple concurrently, so serialize schema setup globally.
        await client.query("select pg_advisory_xact_lock(hashtext('hunow:schema'))");
        await client.query(SCHEMA_SQL);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        schemaReady = undefined;
        throw error;
      } finally {
        client.release();
      }
    })();
  }
  await schemaReady;
}

async function ensureSeeded() {
  await ensureSchema();
  // Seed once per function instance so any entry point (article, event, place page)
  // gets seed data without requiring a store hydration first.
  if (!seedReady) {
    seedReady = seedIfEmpty();
  }
  await seedReady;
  await ensureAdvanceLandingPages();
  await ensureHullFairTravelGuides2026();
  await ensureAnnualEventPages();
  await ensureEditorialPagesSeptember2026();
  await ensureHullFairParkingGuide2026();
  await ensureSundayDinnerSeo();
  await ensureFireworksGuide2026();
  await ensureEditorialSourceCorrections2026();
  await ensureSundayDinnerDepth2026();
  await ensureBrunchGuideDepth();
  await ensureChristmasSwitchOnDate2026();
}

async function ensureChristmasSwitchOnDate2026() {
  const article = seedArticles.find((item) => item.slug === "essential-guide-to-christmas-in-hull");
  const section = article?.content.match(/<h2>1\. Queen Victoria Square[\s\S]*?(?=<h2>2\.)/)?.[0];
  if (!section) return;
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const marker = await client.query(
      `insert into site_settings (key, value)
       values ('migration:christmas-switch-on-date-2026-11-13', 'true'::jsonb)
       on conflict (key) do nothing returning key`,
    );
    if (marker.rowCount) {
      await client.query(
        `update articles set data = jsonb_set(data, '{content}',
         to_jsonb(regexp_replace(data->>'content', '<h2>1\\. Queen Victoria Square[\\s\\S]*?<h2>2\\.', $1)))
         where slug = 'essential-guide-to-christmas-in-hull'`,
        [section + "<h2>2."],
      );
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function ensureSundayDinnerDepth2026() {
  const article = seedArticles.find(
    (item) => item.slug === "best-sunday-roasts-hull-east-yorkshire",
  );
  if (!article) return;
  const client = await getPool().connect();
  let updated = false;
  try {
    await client.query("begin");
    const marker = await client.query(
      `insert into site_settings (key, value)
       values ('migration:sunday-dinner-venues-2026-10-01', 'true'::jsonb)
       on conflict (key) do nothing returning key`,
    );
    if (marker.rowCount) {
      await client.query(
        `update articles set data = data || $1::jsonb where slug = $2`,
        [
          JSON.stringify({
            title: article.title,
            content: article.content,
            excerpt: article.excerpt,
            seo: article.seo,
            verifiedDate: article.verifiedDate,
            verifiedNote: article.verifiedNote,
            editorialBadge: article.editorialBadge,
            honestVerdict: article.honestVerdict,
            priceCheck: article.priceCheck,
            tags: article.tags,
          }),
          article.slug,
        ],
      );
      updated = true;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  if (updated) {
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:store");
  }
}

async function ensureBrunchGuideDepth() {
  const article = seedArticles.find((item) => item.slug === "best-brunches-hull-saturday");
  if (!article) return;
  const pool = getPool();
  const marker = await pool.query(
    `insert into site_settings (key, value)
     values ('migration:brunch-guide-depth-2026', 'done')
     on conflict (key) do nothing
     returning key`,
  );
  if (!marker.rowCount) return;
  await pool.query(
    `update articles
     set data = jsonb_set(
       jsonb_set(
         jsonb_set(
           jsonb_set(
             jsonb_set(
               jsonb_set(data, '{title}', $1::jsonb),
               '{excerpt}', $2::jsonb
             ),
             '{content}', $3::jsonb
           ),
           '{tags}', $4::jsonb
         ),
         '{readingMinutes}', $5::jsonb
       ),
       '{seo}', $6::jsonb
     )
     where slug = $7`,
    [
      JSON.stringify(article.title),
      JSON.stringify(article.excerpt),
      JSON.stringify(article.content),
      JSON.stringify(article.tags),
      JSON.stringify(article.readingMinutes),
      JSON.stringify(article.seo),
      article.slug,
    ],
  );
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:store");
}

async function ensureFireworksGuide2026() {
  const article = seedArticles.find(
    (item) => item.slug === "hull-bonfire-night-fireworks-guide-2026",
  );
  if (!article) return;
  const pool = getPool();
  const marker = await pool.query(
    `insert into site_settings (key, value)
     values ('migration:hull-fireworks-guide-2026-v2', 'done')
     on conflict (key) do nothing
     returning key`,
  );
  if (!marker.rowCount) return;
  await pool.query(
    `update articles
     set data = jsonb_set(
       jsonb_set(
         jsonb_set(
           jsonb_set(
             jsonb_set(data, '{title}', $1::jsonb),
             '{excerpt}', $2::jsonb
           ),
           '{content}', $3::jsonb
         ),
         '{tags}', $4::jsonb
       ),
       '{seo}', $5::jsonb
     )
     where slug = $6`,
    [
      JSON.stringify(article.title),
      JSON.stringify(article.excerpt),
      JSON.stringify(article.content),
      JSON.stringify(article.tags),
      JSON.stringify(article.seo),
      article.slug,
    ],
  );
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:store");
}

async function ensureEditorialPagesSeptember2026() {
  const pageIds = [
    "article-hull-fair-ride-prices-2026",
    "article-hull-fair-food-guide",
    "article-hull-fair-family-guide-2026",
    "article-hull-fair-accessibility-guide-2026",
    "article-brantingham-park-fireworks-2026",
  ];
  const pages = seedArticles.filter((article) => pageIds.includes(article.id));
  const pool = getPool();
  const marker = await pool.query(
    `insert into site_settings (key, value)
     values ('migration:editorial-pages-september-2026', 'done')
     on conflict (key) do nothing
     returning key`,
  );
  if (!marker.rowCount) return;

  for (const page of pages) {
    await pool.query(
      `insert into articles (id, data) values ($1, $2)
       on conflict (id) do update set data = excluded.data`,
      [page.id, JSON.stringify(page)],
    );
  }
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:store");
}

async function ensureHullFairParkingGuide2026() {
  const article = seedArticles.find((item) => item.slug === "guide-to-parking-at-hull-fair");
  if (!article) return;

  const client = await getPool().connect();
  let updated = false;
  try {
    await client.query("begin");
    const marker = await client.query(
      `insert into site_settings (key, value)
       values ('migration:hull-fair-parking-guide-2026-correction', 'true'::jsonb)
       on conflict (key) do nothing
       returning key`,
    );
    if (marker.rowCount) {
      const result = await client.query(
        `update articles
         set data = jsonb_set(
           jsonb_set(
             jsonb_set(
               jsonb_set(data, '{title}', $1::jsonb),
               '{excerpt}', $2::jsonb
             ),
             '{content}', $3::jsonb
           ),
           '{seo}', $4::jsonb
         )
         where slug = $5`,
        [
          JSON.stringify(article.title),
          JSON.stringify(article.excerpt),
          JSON.stringify(article.content),
          JSON.stringify(article.seo),
          article.slug,
        ],
      );
      if (!result.rowCount) {
        await client.query("insert into articles (id, data) values ($1, $2)", [
          article.id,
          JSON.stringify(article),
        ]);
      }
      updated = true;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  if (updated) {
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:store");
  }
}

async function ensureEditorialSourceCorrections2026() {
  const slugs = [
    "hull-bonfire-night-fireworks-guide-2026",
    "best-sunday-roasts-hull-east-yorkshire",
  ];
  const articles = seedArticles.filter((article) => slugs.includes(article.slug));
  if (articles.length !== slugs.length) return;

  const client = await getPool().connect();
  let updated = false;
  try {
    await client.query("begin");
    const marker = await client.query(
      `insert into site_settings (key, value)
       values ('migration:editorial-source-corrections-2026', 'true'::jsonb)
       on conflict (key) do nothing
       returning key`,
    );
    if (marker.rowCount) {
      for (const article of articles) {
        const result = await client.query(
          `update articles
           set data = jsonb_set(
             jsonb_set(
               jsonb_set(data, '{content}', $1::jsonb),
               '{excerpt}', $2::jsonb
             ),
             '{seo}', $3::jsonb
           )
           where slug = $4`,
          [
            JSON.stringify(article.content),
            JSON.stringify(article.excerpt),
            JSON.stringify(article.seo),
            article.slug,
          ],
        );
        if (!result.rowCount) {
          await client.query("insert into articles (id, data) values ($1, $2)", [
            article.id,
            JSON.stringify(article),
          ]);
        }
      }
      updated = true;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  if (updated) {
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:store");
  }
}

async function ensureSundayDinnerSeo() {
  const article = seedArticles.find(
    (item) => item.slug === "best-sunday-roasts-hull-east-yorkshire",
  );
  if (!article) return;
  const pool = getPool();
  const marker = await pool.query(
    `insert into site_settings (key, value)
     values ('migration:sunday-dinner-seo-2026', 'done')
     on conflict (key) do nothing
     returning key`,
  );
  if (!marker.rowCount) return;
  await pool.query(
    `update articles
     set data = jsonb_set(
       jsonb_set(
         jsonb_set(data, '{title}', $1::jsonb),
         '{excerpt}', $2::jsonb
       ),
       '{seo}', $3::jsonb
     )
     where slug = $4`,
    [
      JSON.stringify(article.title),
      JSON.stringify(article.excerpt),
      JSON.stringify(article.seo),
      article.slug,
    ],
  );
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:store");
}

let advanceLandingPagesReady = false;

async function ensureAdvanceLandingPages() {
  if (advanceLandingPagesReady) return;

  const pageIds = ["article-hull-fair-opening-times-2026", "article-hull-fair-buses-2026"];
  const pages = seedArticles.filter((article) => pageIds.includes(article.id));
  const client = await getPool().connect();
  let inserted = false;

  try {
    await client.query("begin");
    const migration = await client.query(
      `insert into site_settings (key, value)
       values ('migration:advance-landing-pages-2026', 'true'::jsonb)
       on conflict (key) do nothing
       returning key`,
    );
    if (migration.rowCount) {
      for (const page of pages) {
        const result = await client.query(
          `insert into articles (id, data) values ($1, $2)
           on conflict (id) do nothing`,
          [page.id, JSON.stringify(page)],
        );
        inserted = inserted || Boolean(result.rowCount);
      }
    }
    await client.query("commit");
    advanceLandingPagesReady = true;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  if (inserted) {
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:store");
  }
}

async function ensureHullFairTravelGuides2026() {
  const slugs = ["hull-fair-buses-2026", "hull-fair-opening-times-2026"];
  const articles = seedArticles.filter((article) => slugs.includes(article.slug));
  if (articles.length !== slugs.length) return;

  const client = await getPool().connect();
  let updated = false;
  try {
    await client.query("begin");
    const marker = await client.query(
      `insert into site_settings (key, value)
       values ('migration:hull-fair-travel-guides-2026', 'true'::jsonb)
       on conflict (key) do nothing
       returning key`,
    );
    if (marker.rowCount) {
      for (const article of articles) {
        await client.query(
          `update articles
           set data = jsonb_set(data, '{content}', $1::jsonb)
           where slug = $2`,
          [JSON.stringify(article.content), article.slug],
        );
      }
      updated = true;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  if (updated) {
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:store");
  }
}

let annualEventsCheckedOn: string | undefined;

async function ensureAnnualEventPages(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  if (annualEventsCheckedOn === today) return;

  const pool = getPool();
  let created = false;

  // Existing databases predate the annual field. Enable it once for the Hull Fair
  // record without re-enabling it if an editor deliberately turns it off later.
  const hullFair = await pool.query("select 1 from events where slug = 'hull-fair-2026' limit 1");
  if (hullFair.rowCount) {
    const migration = await pool.query(
      `insert into site_settings (key, value)
       values ('migration:hull-fair-annual', 'true'::jsonb)
       on conflict (key) do nothing
       returning key`,
    );
    if (migration.rowCount) {
      await pool.query(
        `update events
         set data = jsonb_set(data, '{recurrence}', '{"type":"annual"}'::jsonb)
         where slug = 'hull-fair-2026' and data->'recurrence' is null`,
      );
    }
  }

  // Repeat so a dormant site can catch up more than one missed year in one request.
  for (let pass = 0; pass < 10; pass += 1) {
    const result = await pool.query<{ data: import("@/types").EventItem }>(
      "select data from events where data->'recurrence'->>'type' = 'annual'",
    );
    let createdThisPass = false;

    for (const row of result.rows) {
      const successor = createAnnualSuccessor(row.data, now);
      if (!successor) continue;

      const existing = await pool.query("select 1 from events where slug = $1 limit 1", [
        successor.slug,
      ]);
      if (existing.rowCount) continue;

      const inserted = await pool.query(
        `insert into events (id, data) values ($1, $2)
         on conflict (id) do nothing`,
        [successor.id, JSON.stringify(successor)],
      );
      if (inserted.rowCount) {
        created = true;
        createdThisPass = true;
      }
    }

    if (!createdThisPass) break;
  }

  annualEventsCheckedOn = today;
  if (created) {
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:store");
  }
}

function emptyStore(): AppStore {
  return {
    articles: [],
    events: [],
    listings: [],
    offers: [],
    submissions: [],
    ads: [],
    media: [],
    collections: [],
    newsletter: [],
  };
}

async function typedRecordCount() {
  const result = await getPool().query<{ count: string }>(
    collections
      .map((collection) => `select count(*)::text as count from ${tables[collection]}`)
      .join(" union all "),
  );
  return result.rows.reduce((sum, row) => sum + Number(row.count ?? 0), 0);
}

async function legacyStore(): Promise<AppStore | undefined> {
  const result = await getPool().query<{
    collection: keyof AppStore;
    data: unknown;
  }>("select collection, data from app_records order by created_at desc");

  if (result.rows.length === 0) return undefined;

  const store = emptyStore();
  for (const row of result.rows) {
    if (row.collection === "newsletter") {
      const email = (row.data as { email?: unknown }).email;
      if (typeof email === "string") store.newsletter.push(email);
      continue;
    }
    if (collections.includes(row.collection as CollectionName)) {
      const collection = row.collection as CollectionName;
      store[collection].push(row.data as never);
    }
  }
  return store;
}

async function seedIfEmpty() {
  const marker = await getPool().query("select 1 from db_initialized limit 1");
  if (marker.rowCount && marker.rowCount > 0) return;

  // Second guard: if the marker was accidentally removed but real content exists,
  // just restore the marker — never overwrite live data with seed data.
  const hasContent = await getPool().query("select 1 from articles limit 1");
  if (hasContent.rowCount && hasContent.rowCount > 0) {
    await getPool().query("insert into db_initialized default values");
    return;
  }

  await saveDatabaseStore(
    (await legacyStore()) ?? (shouldSeedDemoContent() ? fallbackStore : emptyFallbackStore),
  );
  await getPool().query("insert into db_initialized default values");
}

export async function getDatabaseStore(): Promise<AppStore> {
  const { cacheGet, cacheSet } = await import("./cache.server");
  const cached = cacheGet<AppStore>("db:store");
  if (cached) return cached;

  try {
    await ensureSchema();
    await seedIfEmpty();

    const store = emptyStore();

    for (const collection of collections) {
      const result = await getPool().query<{ data: unknown }>(
        `select data from ${tables[collection]} order by created_at desc`,
      );
      store[collection] = result.rows.map((row) => row.data) as never;
    }

    const subscribers = await getPool().query<{ email: string }>(
      "select email from newsletter_subscribers order by created_at desc",
    );
    store.newsletter = subscribers.rows.map((row) => row.email);

    cacheSet("db:store", store, 5 * 60_000); // cache for 5 minutes
    return store;
  } catch (error) {
    console.error("Database query failed in getDatabaseStore; using fallbackStore:", error);
    cacheSet("db:store", fallbackStore, 60_000); // cache fallback for 1 minute
    return fallbackStore;
  }
}

export async function saveDatabaseStore(store: AppStore) {
  await ensureSchema();

  const client = await getPool().connect();
  try {
    await client.query("begin");

    for (const collection of collections) {
      const records = store[collection] as StoredRecord[];
      const ids = records.map((record) => record.id);
      if (ids.length > 0) {
        await client.query(`delete from ${tables[collection]} where not (id = any($1::text[]))`, [
          ids,
        ]);
      } else {
        await client.query(`delete from ${tables[collection]}`);
      }
      for (const record of records) {
        await client.query(
          `insert into ${tables[collection]} (id, data) values ($1, $2)
           on conflict (id) do update set data = excluded.data`,
          [record.id, JSON.stringify(record)],
        );
      }
    }

    // newsletter_subscribers is managed exclusively by addNewsletterSubscriber /
    // removeNewsletterSubscriber. Never touch it from a full-store save — the
    // in-memory store snapshot can be stale relative to direct DB writes and
    // would silently delete subscribers that signed up since the last hydration.

    await client.query("delete from app_records where collection != 'newsletter'");
    for (const collection of collections) {
      for (const record of store[collection] as StoredRecord[]) {
        await client.query("insert into app_records (collection, id, data) values ($1, $2, $3)", [
          collection,
          record.id,
          JSON.stringify(record),
        ]);
      }
    }

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

// ---- Targeted single-record writes (avoids full-store replace) ----

type UpsertTable = "articles" | "events" | "listings" | "offers" | "ads" | "media" | "collections";

async function upsertRecord(table: UpsertTable, id: string, data: unknown) {
  await ensureSchema();
  await getPool().query(
    `insert into ${table} (id, data) values ($1, $2)
     on conflict (id) do update set data = $2, updated_at = now()`,
    [id, JSON.stringify(data)],
  );
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:store");
}

async function deleteRecord(table: UpsertTable, id: string) {
  await ensureSchema();
  await getPool().query(`delete from ${table} where id = $1`, [id]);
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:store");
}

export async function upsertArticle(article: import("@/types").Article) {
  await upsertRecord("articles", article.id, article);
  const { cacheInvalidate } = await import("./cache.server");
  if (article.slug) cacheInvalidate(`db:article:${article.slug}`);
}
export async function deleteArticle(id: string) {
  await deleteRecord("articles", id);
}

export async function upsertEvent(event: import("@/types").EventItem) {
  // The admin form does not carry the importer's own fields, so keep them when it saves
  await ensureSchema();
  const existing = await getPool().query<{ data: import("@/types").EventItem }>(
    "select data from events where id = $1",
    [event.id],
  );
  const previous = existing.rows[0]?.data;
  if (previous) {
    event = {
      ...event,
      importVersion: event.importVersion ?? previous.importVersion,
      area: event.area ?? previous.area,
      coordinates: event.coordinates ?? previous.coordinates,
      tags: event.tags ?? previous.tags,
      isAway: event.isAway ?? previous.isAway,
    };
  }
  await upsertRecord("events", event.id, event);
  const { cacheInvalidate } = await import("./cache.server");
  if (event.slug) cacheInvalidate(`db:event:${event.slug}`);
  annualEventsCheckedOn = undefined;
  await ensureAnnualEventPages();
}
export async function deleteEvent(id: string) {
  await ensureSchema();
  const pool = getPool();
  try {
    const evRes = await pool.query<{ data: import("@/types").EventItem }>(
      "SELECT data FROM events WHERE id = $1",
      [id],
    );
    if (evRes.rows[0]?.data) {
      const ev = evRes.rows[0].data;
      await pool.query(
        `INSERT INTO deleted_events (id, title, start_date, slug, ticket_url, deleted_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (id) DO UPDATE SET deleted_at = NOW()`,
        [id, ev.title || "", ev.startDate || "", ev.slug || "", ev.ticketUrl || ""],
      );
    }
  } catch (err) {
    console.warn("Failed to record deleted_event tombstone:", err);
  }
  await deleteRecord("events", id);
}
export async function bulkArchiveEvents(beforeDate: string) {
  await ensureSchema();
  const result = await getPool().query<{ id: string; data: import("@/types").EventItem }>(
    "select id, data from events where status = 'published' and start_date < $1",
    [beforeDate],
  );
  for (const row of result.rows) {
    const updated = { ...row.data, status: "expired" as const };
    await getPool().query("update events set data = $2 where id = $1", [
      row.id,
      JSON.stringify(updated),
    ]);
  }
  return result.rowCount ?? 0;
}

export async function upsertListing(listing: import("@/types").Listing) {
  await upsertRecord("listings", listing.id, listing);
}
export async function deleteListing(id: string) {
  await deleteRecord("listings", id);
}

export async function upsertOffer(offer: import("@/types").Offer) {
  await upsertRecord("offers", offer.id, offer);
}
export async function deleteOffer(id: string) {
  await deleteRecord("offers", id);
}

export async function searchContent(term: string) {
  const { cacheGet, cacheSet } = await import("./cache.server");
  const query = term.trim();
  if (query.length < 2) {
    return { articles: [], events: [], listings: [], offers: [] };
  }

  const cacheKey = `search:${query.toLowerCase()}`;
  const cached = cacheGet<{
    articles: import("@/types").Article[];
    events: import("@/types").EventItem[];
    listings: import("@/types").Listing[];
    offers: import("@/types").Offer[];
  }>(cacheKey);
  if (cached) return cached;

  await ensureSeeded();
  const pool = getPool();
  const [articles, events, listings, offers] = await Promise.all([
    pool.query<{ data: import("@/types").Article }>(
      `
      select data
      from articles, websearch_to_tsquery('english', $1) q
      where status = 'published'
        and to_tsvector('english',
          coalesce(data->>'title', '') || ' ' ||
          coalesce(data->>'excerpt', '') || ' ' ||
          coalesce(data->>'category', '') || ' ' ||
          coalesce(data->>'subcategory', '') || ' ' ||
          coalesce(data->>'tags', '')
        ) @@ q
      order by ts_rank_cd(
        to_tsvector('english',
          coalesce(data->>'title', '') || ' ' ||
          coalesce(data->>'excerpt', '') || ' ' ||
          coalesce(data->>'category', '') || ' ' ||
          coalesce(data->>'subcategory', '') || ' ' ||
          coalesce(data->>'tags', '')
        ),
        q
      ) desc, data->>'publishedAt' desc
      limit 20
      `,
      [query],
    ),
    pool.query<{ data: import("@/types").EventItem }>(
      `
      select data
      from events, websearch_to_tsquery('english', $1) q
      where status = 'published'
        and to_tsvector('english',
          coalesce(data->>'title', '') || ' ' ||
          coalesce(data->>'description', '') || ' ' ||
          coalesce(data->>'category', '') || ' ' ||
          coalesce(data->>'locationName', '') || ' ' ||
          coalesce(data->>'address', '')
        ) @@ q
      order by data->>'startDate' asc
      limit 20
      `,
      [query],
    ),
    pool.query<{ data: import("@/types").Listing }>(
      `
      select data
      from listings, websearch_to_tsquery('english', $1) q
      where to_tsvector('english',
          coalesce(data->>'name', '') || ' ' ||
          coalesce(data->>'description', '') || ' ' ||
          coalesce(data->>'category', '') || ' ' ||
          coalesce(data->>'area', '') || ' ' ||
          coalesce(data->>'tags', '')
        ) @@ q
      order by (data->>'isFeatured')::boolean desc, data->>'name' asc
      limit 20
      `,
      [query],
    ),
    pool.query<{ data: import("@/types").Offer }>(
      `
      select data
      from offers, websearch_to_tsquery('english', $1) q
      where status = 'active'
        and coalesce(nullif(data->>'startDate', '')::date, date '0001-01-01') <= current_date
        and coalesce(nullif(data->>'endDate', '')::date, date '9999-12-31') >= current_date
        and to_tsvector('english',
          coalesce(data->>'title', '') || ' ' ||
          coalesce(data->>'businessName', '') || ' ' ||
          coalesce(data->>'description', '') || ' ' ||
          coalesce(data->>'category', '')
        ) @@ q
      order by (data->>'isFeatured')::boolean desc, data->>'endDate' asc
      limit 20
      `,
      [query],
    ),
  ]);
  const result = {
    articles: articles.rows.map((row) => row.data),
    events: events.rows.map((row) => row.data),
    listings: listings.rows.map((row) => row.data),
    offers: offers.rows.map((row) => row.data),
  };
  cacheSet(cacheKey, result, 300_000); // cache for 5 minutes
  return result;
}

export async function upsertAd(ad: import("@/types").AdPlacement) {
  await upsertRecord("ads", ad.id, ad);
}
export async function deleteAd(id: string) {
  await deleteRecord("ads", id);
}

export async function upsertMedia(asset: import("@/types").MediaAsset) {
  await upsertRecord("media", asset.id, asset);
}
export async function deleteMedia(id: string) {
  await deleteRecord("media", id);
}

export async function upsertCollection(collection: import("@/types").EditorialCollection) {
  await upsertRecord("collections", collection.id, collection);
}
export async function deleteCollection(id: string) {
  await deleteRecord("collections", id);
}

export async function resetDatabaseToEmpty() {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("begin");
    for (const table of Object.values(tables)) {
      await client.query(`delete from ${table}`);
    }
    await client.query("delete from app_records");
    await client.query("delete from newsletter_subscribers");
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  seedReady = undefined;
}

export async function getArticleBySlug(slug: string) {
  const { cacheGet, cacheSet } = await import("./cache.server");
  const cacheKey = `db:article:${slug}`;
  const cached = cacheGet<import("@/types").Article | null>(cacheKey);
  if (cached !== undefined) return cached ?? undefined;

  try {
    await ensureSeeded();
    const result = await getPool().query<{ data: unknown }>(
      "select data from articles where slug = $1 limit 1",
      [slug],
    );
    const article = (result.rows[0]?.data as import("@/types").Article | undefined) ?? null;
    cacheSet(cacheKey, article, 10 * 60_000); // 10 minutes
    return article ?? undefined;
  } catch (error) {
    console.error(`Database query failed in getArticleBySlug(${slug}); using seed fallback:`, error);
    const fallback = seedArticles.find((a) => a.slug === slug) ?? null;
    cacheSet(cacheKey, fallback, 60_000);
    return fallback ?? undefined;
  }
}

export async function getEventBySlug(slug: string) {
  const { cacheGet, cacheSet } = await import("./cache.server");
  const cacheKey = `db:event:${slug}`;
  const cached = cacheGet<import("@/types").EventItem | null>(cacheKey);
  if (cached !== undefined) return cached ?? undefined;

  try {
    await ensureSeeded();
    const result = await getPool().query<{ data: unknown }>(
      "select data from events where slug = $1 limit 1",
      [slug],
    );
    const event = (result.rows[0]?.data as import("@/types").EventItem | undefined) ?? null;
    cacheSet(cacheKey, event, 10 * 60_000); // 10 minutes
    return event ?? undefined;
  } catch (error) {
    console.error(`Database query failed in getEventBySlug(${slug}); using seed fallback:`, error);
    const fallback = seedEvents.find((e) => e.slug === slug) ?? null;
    cacheSet(cacheKey, fallback, 60_000);
    return fallback ?? undefined;
  }
}

export async function getListingBySlug(slug: string) {
  const { cacheGet, cacheSet } = await import("./cache.server");
  const cacheKey = `db:listing:${slug}`;
  const cached = cacheGet<import("@/types").Listing | null>(cacheKey);
  if (cached !== undefined) return cached ?? undefined;

  try {
    await ensureSeeded();
    const result = await getPool().query<{ data: unknown }>(
      "select data from listings where slug = $1 limit 1",
      [slug],
    );
    const listing = (result.rows[0]?.data as import("@/types").Listing | undefined) ?? null;
    cacheSet(cacheKey, listing, 10 * 60_000); // 10 minutes
    return listing ?? undefined;
  } catch (error) {
    console.error(`Database query failed in getListingBySlug(${slug}); using seed fallback:`, error);
    const fallback = seedListings.find((l) => l.slug === slug) ?? null;
    cacheSet(cacheKey, fallback, 60_000);
    return fallback ?? undefined;
  }
}

export async function getPagedListings(options: {
  category?: string;
  area?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  try {
    await ensureSeeded();
    const cat = options.category && options.category !== "All" ? options.category : null;
    const area = options.area && options.area !== "All" ? options.area : null;
    const q = options.q ? `%${options.q}%` : null;
    const page = options.page ?? 1;
    const limit = options.limit ?? 12;
    const offset = (page - 1) * limit;

    let query = "select data from listings where 1=1";
    let countQuery = "select count(*) from listings where 1=1";
    const params: unknown[] = [];
    let paramIndex = 1;

    if (cat) {
      query += ` and category = $${paramIndex}`;
      countQuery += ` and category = $${paramIndex}`;
      params.push(cat);
      paramIndex++;
    }

    if (area) {
      query += ` and area = $${paramIndex}`;
      countQuery += ` and area = $${paramIndex}`;
      params.push(area);
      paramIndex++;
    }

    if (q) {
      query += ` and (data->>'name' ilike $${paramIndex} or data->>'description' ilike $${paramIndex})`;
      countQuery += ` and (data->>'name' ilike $${paramIndex} or data->>'description' ilike $${paramIndex})`;
      params.push(q);
      paramIndex++;
    }

    query += " order by created_at desc";
    query += ` limit $${paramIndex} offset $${paramIndex + 1}`;
    params.push(limit, offset);

    const pool = getPool();
    const [itemsResult, countResult] = await Promise.all([
      pool.query<{ data: unknown }>(query, params),
      pool.query<{ count: string }>(countQuery, params.slice(0, paramIndex - 1)),
    ]);

    return {
      items: itemsResult.rows.map((r) => r.data) as import("@/types").Listing[],
      totalCount: Number(countResult.rows[0].count),
    };
  } catch (error) {
    console.error("Database query failed in getPagedListings; using seed fallback:", error);
    let filtered = seedListings;
    if (options.category && options.category !== "All") {
      filtered = filtered.filter((l) => l.category === options.category);
    }
    if (options.area && options.area !== "All") {
      filtered = filtered.filter((l) => l.area === options.area);
    }
    if (options.q) {
      const qLower = options.q.toLowerCase();
      filtered = filtered.filter(
        (l) => l.name.toLowerCase().includes(qLower) || l.description?.toLowerCase().includes(qLower),
      );
    }
    const page = options.page ?? 1;
    const limit = options.limit ?? 12;
    const offset = (page - 1) * limit;
    return {
      items: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }
}

export async function getPagedEvents(options: {
  category?: string;
  freeOnly?: boolean;
  when?: "today" | "weekend" | "all";
  q?: string;
  page?: number;
  limit?: number;
  status?: string;
  sort?: "soonest" | "latest" | "az";
}) {
  try {
    await ensureSeeded();
    const cat = options.category && options.category !== "All" ? options.category : null;
    const q = options.q ? `%${options.q}%` : null;
    const freeOnly = options.freeOnly ?? false;
    const when = options.when ?? "all";
    const page = options.page ?? 1;
    const limit = options.limit ?? 12;
    const offset = (page - 1) * limit;
    const status = options.status ?? "published";

    let query = "select data from events where coalesce(data->>'isAway', 'false') <> 'true'";
    let countQuery =
      "select count(*) from events where coalesce(data->>'isAway', 'false') <> 'true'";
    const params: unknown[] = [];
    let paramIndex = 1;

    if (cat) {
      query += ` and data->>'category' = $${paramIndex}`;
      countQuery += ` and data->>'category' = $${paramIndex}`;
      params.push(cat);
      paramIndex++;
    }

    if (freeOnly) {
      query += ` and (data->>'isFree')::boolean = true`;
      countQuery += ` and (data->>'isFree')::boolean = true`;
    }

    const today = new Date().toISOString().slice(0, 10);
    // An event counts if any day of its run falls inside the window
    let from = today;
    let to: string | null = null;
    if (when === "today") {
      to = today;
    } else if (when === "weekend") {
      const now = new Date(`${today}T12:00:00Z`);
      const weekday = now.getUTCDay();
      const start = new Date(now);
      // Friday evening to Sunday; on a Saturday or Sunday the weekend is already here
      if (weekday >= 1 && weekday <= 4) start.setUTCDate(now.getUTCDate() + (5 - weekday));
      const end = new Date(start);
      end.setUTCDate(start.getUTCDate() + ((7 - start.getUTCDay()) % 7));
      from = start.toISOString().slice(0, 10);
      to = end.toISOString().slice(0, 10);
    }
    const window = ` and coalesce(nullif(data->>'endDate', ''), data->>'startDate') >= $${paramIndex}`;
    query += window;
    countQuery += window;
    params.push(from);
    paramIndex++;
    if (to) {
      query += ` and data->>'startDate' <= $${paramIndex}`;
      countQuery += ` and data->>'startDate' <= $${paramIndex}`;
      params.push(to);
      paramIndex++;
    }

    if (q) {
      query += ` and (data->>'title' ilike $${paramIndex} or data->>'locationName' ilike $${paramIndex})`;
      countQuery += ` and (data->>'title' ilike $${paramIndex} or data->>'locationName' ilike $${paramIndex})`;
      params.push(q);
      paramIndex++;
    }

    if (status) {
      query += ` and data->>'status' = $${paramIndex}`;
      countQuery += ` and data->>'status' = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    query +=
      options.sort === "latest"
        ? " order by data->>'startDate' desc, created_at desc"
        : options.sort === "az"
          ? " order by lower(data->>'title') asc, data->>'startDate' asc"
          : " order by data->>'startDate' asc, created_at desc";
    query += ` limit $${paramIndex} offset $${paramIndex + 1}`;
    params.push(limit, offset);

    const pool = getPool();
    const [itemsResult, countResult] = await Promise.all([
      pool.query<{ data: unknown }>(query, params),
      pool.query<{ count: string }>(countQuery, params.slice(0, paramIndex - 1)),
    ]);

    return {
      items: itemsResult.rows.map((r) => r.data) as import("@/types").EventItem[],
      totalCount: Number(countResult.rows[0].count),
    };
  } catch (error) {
    console.error("Database query failed in getPagedEvents; using seed fallback:", error);
    let filtered = seedEvents.filter((e) => !options.status || e.status === options.status);
    if (options.category && options.category !== "All") {
      filtered = filtered.filter((e) => e.category === options.category);
    }
    if (options.freeOnly) {
      filtered = filtered.filter((e) => e.isFree);
    }
    if (options.q) {
      const qLower = options.q.toLowerCase();
      filtered = filtered.filter(
        (e) => e.title.toLowerCase().includes(qLower) || e.locationName?.toLowerCase().includes(qLower),
      );
    }
    const page = options.page ?? 1;
    const limit = options.limit ?? 12;
    const offset = (page - 1) * limit;
    return {
      items: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }
}

export async function getPagedArticles(options: {
  category?: string;
  page?: number;
  limit?: number;
  /** Overrides the page-based offset, e.g. when page 1 carries an extra lead story */
  offset?: number;
  status?: string;
  sort?: "newest" | "oldest" | "az";
}) {
  try {
    await ensureSeeded();
    const cat = options.category && options.category !== "All" ? options.category : null;
    const page = options.page ?? 1;
    const limit = options.limit ?? 12;
    const offset = options.offset ?? (page - 1) * limit;
    const status = options.status ?? "published";

    let query = "select data from articles where 1=1";
    let countQuery = "select count(*) from articles where 1=1";
    const params: unknown[] = [];
    let paramIndex = 1;

    if (cat) {
      query += ` and category = $${paramIndex}`;
      countQuery += ` and category = $${paramIndex}`;
      params.push(cat);
      paramIndex++;
    }

    if (status) {
      query += ` and data->>'status' = $${paramIndex}`;
      countQuery += ` and data->>'status' = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    query +=
      options.sort === "oldest"
        ? " order by created_at asc"
        : options.sort === "az"
          ? " order by lower(data->>'title') asc"
          : " order by created_at desc";
    query += ` limit $${paramIndex} offset $${paramIndex + 1}`;
    params.push(limit, offset);

    const pool = getPool();
    const [itemsResult, countResult] = await Promise.all([
      pool.query<{ data: unknown }>(query, params),
      pool.query<{ count: string }>(countQuery, params.slice(0, paramIndex - 1)),
    ]);

    return {
      items: itemsResult.rows.map((r) => r.data) as import("@/types").Article[],
      totalCount: Number(countResult.rows[0].count),
    };
  } catch (error) {
    console.error("Database query failed in getPagedArticles; using seed fallback:", error);
    let filtered = seedArticles.filter((a) => !options.status || a.status === options.status);
    if (options.category && options.category !== "All") {
      filtered = filtered.filter((a) => a.category === options.category);
    }
    const page = options.page ?? 1;
    const limit = options.limit ?? 12;
    const offset = (page - 1) * limit;
    return {
      items: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }
}

export async function recordAdEvent(adId: string, eventType: "impression" | "click") {
  await ensureSchema();
  await seedIfEmpty();

  const client = await getPool().connect();
  try {
    await client.query("begin");
    const adResult = await client.query<{ data: AdPlacement }>(
      "select data from ads where id = $1 for update",
      [adId],
    );
    const ad = adResult.rows[0]?.data;
    if (!ad || ad.status !== "active") {
      await client.query("rollback");
      return ad;
    }

    const next: AdPlacement = {
      ...ad,
      impressions: ad.impressions + (eventType === "impression" ? 1 : 0),
      clicks: ad.clicks + (eventType === "click" ? 1 : 0),
    };

    await client.query("insert into ad_events (ad_id, event_type) values ($1, $2)", [
      adId,
      eventType,
    ]);
    await client.query("update ads set data = $2 where id = $1", [adId, JSON.stringify(next)]);
    await client.query("commit");
    return next;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function addNewsletterSubscriber(
  email: string,
  segments: ("events" | "offers" | "businesses")[] = [],
) {
  await ensureSchema();
  const normalised = email.trim().toLowerCase();
  const token = await makeUniqueUnsubscribeToken();
  const uniqueSegments = ["all", ...Array.from(new Set(segments))];
  await getPool().query(
    `insert into newsletter_subscribers (email, unsubscribe_token, segments)
     values ($1, $2, $3::jsonb)
     on conflict (email) do update set
       unsubscribe_token = coalesce(newsletter_subscribers.unsubscribe_token, excluded.unsubscribe_token),
       segments = excluded.segments`,
    [normalised, token, JSON.stringify(uniqueSegments)],
  );
  await getPool().query(
    "insert into app_records (collection, id, data) values ($1, $2, $3) on conflict do nothing",
    ["newsletter", normalised, JSON.stringify({ email: normalised })],
  );
}

export type ImportSubscriberInput = {
  email: string;
  segments?: string[];
  createdAt?: string | null;
};

export async function importNewsletterSubscribers(
  subscribers: ImportSubscriberInput[],
  defaultSegments: ("events" | "offers" | "businesses")[] = [],
): Promise<{
  total: number;
  inserted: number;
  updated: number;
  errors: string[];
}> {
  await ensureSchema();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const validMap = new Map<string, { email: string; segments: string[]; createdAt: string }>();
  const errors: string[] = [];

  for (const item of subscribers) {
    const normalised = item.email?.trim().toLowerCase();
    if (!normalised || !emailRegex.test(normalised)) {
      errors.push(`Invalid email format: "${item.email}"`);
      continue;
    }

    let createdAt = new Date().toISOString();
    if (item.createdAt) {
      const parsed = new Date(item.createdAt);
      if (!isNaN(parsed.getTime())) {
        createdAt = parsed.toISOString();
      }
    }

    const segments = Array.from(
      new Set(["all", ...defaultSegments, ...(item.segments || [])]),
    );

    const existing = validMap.get(normalised);
    if (existing) {
      const mergedSegments = Array.from(new Set([...existing.segments, ...segments]));
      const earlierDate =
        new Date(existing.createdAt) < new Date(createdAt) ? existing.createdAt : createdAt;
      validMap.set(normalised, {
        email: normalised,
        segments: mergedSegments,
        createdAt: earlierDate,
      });
    } else {
      validMap.set(normalised, {
        email: normalised,
        segments,
        createdAt,
      });
    }
  }

  const validItems = Array.from(validMap.values());
  if (validItems.length === 0) {
    return { total: 0, inserted: 0, updated: 0, errors };
  }

  const pool = getPool();
  const client = await pool.connect();
  let inserted = 0;
  let updated = 0;

  try {
    await client.query("begin");

    const existingResult = await client.query<{ email: string }>(
      "select email from newsletter_subscribers where email = any($1)",
      [validItems.map((v) => v.email)],
    );
    const existingEmails = new Set(existingResult.rows.map((r) => r.email));

    for (const item of validItems) {
      const isExisting = existingEmails.has(item.email);
      const token = await makeUniqueUnsubscribeToken();

      await client.query(
        `insert into newsletter_subscribers (email, unsubscribe_token, segments, created_at)
         values ($1, $2, $3::jsonb, $4::timestamptz)
         on conflict (email) do update set
           unsubscribe_token = coalesce(newsletter_subscribers.unsubscribe_token, excluded.unsubscribe_token),
           segments = (
             select jsonb_agg(distinct elem)
             from jsonb_array_elements_text(coalesce(newsletter_subscribers.segments, '["all"]'::jsonb) || excluded.segments) as elem
           ),
           created_at = case
             when newsletter_subscribers.created_at is null then excluded.created_at
             when excluded.created_at is null then newsletter_subscribers.created_at
             else least(newsletter_subscribers.created_at, excluded.created_at)
           end`,
        [item.email, token, JSON.stringify(item.segments), item.createdAt],
      );

      await client.query(
        "insert into app_records (collection, id, data) values ($1, $2, $3) on conflict do nothing",
        ["newsletter", item.email, JSON.stringify({ email: item.email })],
      );

      if (isExisting) {
        updated++;
      } else {
        inserted++;
      }
    }

    await client.query("commit");

    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:store");

    return {
      total: validItems.length,
      inserted,
      updated,
      errors,
    };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function addPublicSubmission(submission: Submission) {
  await ensureSchema();
  await getPool().query("insert into submissions (id, data) values ($1, $2)", [
    submission.id,
    JSON.stringify(submission),
  ]);
  await getPool().query("insert into app_records (collection, id, data) values ($1, $2, $3)", [
    "submissions",
    submission.id,
    JSON.stringify(submission),
  ]);
}

export async function incrementOfferRedemption(offerId: string) {
  await ensureSchema();
  const result = await getPool().query<{ data: unknown }>("select data from offers where id = $1", [
    offerId,
  ]);
  const current = result.rows[0]?.data as { redemptionCount?: number } | undefined;
  if (!current) throw new Error("Offer not found.");
  const next = {
    ...current,
    redemptionCount: Number(current.redemptionCount ?? 0) + 1,
  };
  await getPool().query("update offers set data = $2 where id = $1", [
    offerId,
    JSON.stringify(next),
  ]);
  await getPool().query(
    "insert into app_records (collection, id, data) values ($1, $2, $3) on conflict (collection, id) do update set data = excluded.data",
    ["offers", offerId, JSON.stringify(next)],
  );
  return next;
}

export async function getAllRedirects() {
  await ensureSchema();
  const result = await getPool().query<{
    id: string;
    from_path: string;
    to_path: string;
    permanent: boolean;
    created_at: string;
  }>(
    "select id, from_path, to_path, permanent, created_at from redirects order by created_at desc",
  );
  return result.rows.map((r) => ({
    id: r.id,
    from: r.from_path,
    to: r.to_path,
    permanent: r.permanent,
    createdAt: r.created_at,
  }));
}

export async function upsertRedirect(id: string, from: string, to: string, permanent: boolean) {
  await ensureSchema();
  const normalFrom = from.startsWith("/") ? from : `/${from}`;
  await getPool().query(
    `insert into redirects (id, from_path, to_path, permanent)
     values ($1, $2, $3, $4)
     on conflict (id) do update set from_path = $2, to_path = $3, permanent = $4`,
    [id, normalFrom, to, permanent],
  );
}

export async function deleteRedirect(id: string) {
  await ensureSchema();
  await getPool().query("delete from redirects where id = $1", [id]);
}

export async function checkRedirect(path: string) {
  await ensureSchema();
  const cleanPath = `/${path.replace(/^\//, "").replace(/\/$/, "")}`;
  const result = await getPool().query<{ to_path: string; permanent: boolean }>(
    `select to_path, permanent from redirects 
     where rtrim(from_path, '/') = $1 or from_path = $1 or from_path = $2
     limit 1`,
    [cleanPath, `${cleanPath}/`],
  );
  return result.rows[0] ?? null;
}

const TAXONOMY_DEFAULTS: Record<string, string[]> = {
  article_categories: [
    "Culture",
    "Eat & Drink",
    "Events",
    "Guides",
    "Hidden Gems",
    "Independent Business",
    "Interviews",
    "Outdoors",
    "Shopping",
    "Sport",
  ],
  event_categories: [
    "Music",
    "Food & Drink",
    "Arts",
    "Comedy",
    "Family",
    "Theatre",
    "Nightlife",
    "Sport",
    "Markets",
    "Community",
    "Talks & Lectures",
    "Exhibitions",
  ],
  listing_categories: [
    "Restaurants",
    "Bars & Pubs",
    "Cafes",
    "Takeaways",
    "Shopping",
    "Entertainment",
    "Health & Beauty",
    "Hotels",
    "Attractions",
    "Parks",
    "Leisure & Fitness",
    "Family Activities",
    "Services",
  ],
  areas: [
    "Old Town",
    "Fruit Market",
    "City Centre",
    "Avenues",
    "Hessle Road",
    "Marina",
    "Waterfront",
    "East Hull",
    "Bransholme",
    "Kingswood",
    "Beverley Road",
    "Anlaby Road",
    "Spring Bank",
  ],
};

export async function getTaxonomyKey(key: string): Promise<string[]> {
  await ensureSchema();
  const result = await getPool().query<{ items: string[] }>(
    "select items from taxonomy where key = $1",
    [key],
  );
  if (result.rows[0]) return result.rows[0].items;
  // Seed defaults on first access
  const defaults = TAXONOMY_DEFAULTS[key] ?? [];
  await getPool().query(
    "insert into taxonomy (key, items) values ($1, $2) on conflict (key) do nothing",
    [key, JSON.stringify(defaults)],
  );
  return defaults;
}

export async function getAllTaxonomy(): Promise<Record<string, string[]>> {
  await ensureSchema();
  // Ensure all default keys exist
  for (const [key, defaults] of Object.entries(TAXONOMY_DEFAULTS)) {
    await getPool().query(
      "insert into taxonomy (key, items) values ($1, $2) on conflict (key) do nothing",
      [key, JSON.stringify(defaults)],
    );
  }
  const result = await getPool().query<{ key: string; items: string[] }>(
    "select key, items from taxonomy order by key",
  );
  return Object.fromEntries(result.rows.map((r) => [r.key, r.items]));
}

export async function setTaxonomyKey(key: string, items: string[]) {
  await ensureSchema();
  await getPool().query(
    "insert into taxonomy (key, items) values ($1, $2) on conflict (key) do update set items = $2",
    [key, JSON.stringify(items)],
  );
}

// ---- Article comments ----

export interface ArticleComment {
  id: string;
  articleId: string;
  authorName: string;
  authorEmail: string;
  body: string;
  approved: boolean;
  createdAt: string;
}

export async function getApprovedComments(articleId: string): Promise<ArticleComment[]> {
  await ensureSchema();
  const r = await getPool().query<{
    id: string;
    article_id: string;
    author_name: string;
    author_email: string;
    body: string;
    approved: boolean;
    created_at: string;
  }>(
    "select * from article_comments where article_id = $1 and approved = true order by created_at asc",
    [articleId],
  );
  return r.rows.map((row) => ({
    id: row.id,
    articleId: row.article_id,
    authorName: row.author_name,
    authorEmail: row.author_email,
    body: row.body,
    approved: row.approved,
    createdAt: row.created_at,
  }));
}

export async function getAllComments(): Promise<ArticleComment[]> {
  await ensureSchema();
  const r = await getPool().query<{
    id: string;
    article_id: string;
    author_name: string;
    author_email: string;
    body: string;
    approved: boolean;
    created_at: string;
  }>("select * from article_comments order by created_at desc");
  return r.rows.map((row) => ({
    id: row.id,
    articleId: row.article_id,
    authorName: row.author_name,
    authorEmail: row.author_email,
    body: row.body,
    approved: row.approved,
    createdAt: row.created_at,
  }));
}

export async function insertComment(c: ArticleComment) {
  await ensureSchema();
  await getPool().query(
    "insert into article_comments (id, article_id, author_name, author_email, body, approved) values ($1, $2, $3, $4, $5, $6)",
    [c.id, c.articleId, c.authorName, c.authorEmail, c.body, c.approved],
  );
}

export async function setCommentApproved(id: string, approved: boolean) {
  await ensureSchema();
  await getPool().query("update article_comments set approved = $2 where id = $1", [id, approved]);
}

export async function deleteComment(id: string) {
  await ensureSchema();
  await getPool().query("delete from article_comments where id = $1", [id]);
}

// ---- Site settings ----

const SETTING_DEFAULTS: Record<string, string> = {
  // Site identity
  site_name: "HU NOW",
  site_tagline: "Hull's Independent City Guide",
  // SEO / metadata
  meta_description: "Events, places, stories and independent businesses across Hull.",
  meta_description_og: "Find what's on, where to eat and what to explore in Hull.",
  og_image: "",
  ga_id: "G-RRCN783REP",
  // Contact
  contact_email: "hello@hunow.co.uk",
  contact_phone: "",
  privacy_url: "",
  // Social
  social_facebook: "",
  social_instagram: "",
  social_twitter: "",
  social_tiktok: "",
  social_youtube: "",
  // Local vibe & header utility ticker
  header_ticker_enabled: "true",
  header_ticker_text: "Hull Fair: 9–17 October on Walton Street · Humber High Tide: 18:42 · Weather: 14°C Overcast",
  // Homepage editor's column
  editor_letter_enabled: "true",
  editor_letter_title: "From the Editor: Why autumn in Hull belongs to Walton Street",
  editor_letter_author: "Callum MacInnes",
  editor_letter_role: "Founder & Editor",
  editor_letter_avatar: "",
  editor_letter_body: "Every October, something shifts across the city. The nights pull in, the wind off the Humber bites a little harder, and Walton Street transforms into an electric sea of neon, fried onions, and waltzer screams. Welcome to the new HU NOW — independently reported, strictly local, and completely free.",
  // Community quote / overheard
  overheard_hull_enabled: "true",
  overheard_hull_quote: "It's not a proper night out in Hull if you haven't lost your voice on the waltzers and covered yourself in chip spice.",
  overheard_hull_source: "Overheard down Princes Ave",
};

let settingDefaultsSeeded: Promise<void> | undefined;

/** Insert any missing default settings once per server instance, in a single round trip. */
function seedSettingDefaults() {
  if (!settingDefaultsSeeded) {
    settingDefaultsSeeded = (async () => {
      const entries = Object.entries(SETTING_DEFAULTS);
      const placeholders = entries.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2})`).join(", ");
      await getPool().query(
        `insert into site_settings (key, value) values ${placeholders} on conflict (key) do nothing`,
        entries.flat(),
      );
      const analyticsMigration = await getPool().query(
        `insert into site_settings (key, value)
         values ('migration:google-analytics-rrcn783rep', 'done')
         on conflict (key) do nothing
         returning key`,
      );
      if (analyticsMigration.rowCount) {
        await getPool().query(
          "update site_settings set value = $1 where key = 'ga_id' and value = ''",
          ["G-RRCN783REP"],
        );
      }
    })().catch((error) => {
      settingDefaultsSeeded = undefined;
      throw error;
    });
  }
  return settingDefaultsSeeded;
}

const SETTINGS_CACHE_KEY = "db:site-settings";

export async function getSiteSettings(): Promise<Record<string, string>> {
  const { cacheGet, cacheSet } = await import("./cache.server");
  const cached = cacheGet<Record<string, string>>(SETTINGS_CACHE_KEY);
  if (cached) return { ...cached };

  await ensureSchema();
  await seedSettingDefaults();
  const r = await getPool().query<{ key: string; value: string }>(
    "select key, value from site_settings",
  );
  const settings = Object.fromEntries(r.rows.map((row) => [row.key, row.value]));
  // Settings are read on every page; a short cache keeps that to one query a minute per instance
  cacheSet(SETTINGS_CACHE_KEY, settings, 60_000);
  return { ...settings };
}

export async function setSiteSetting(key: string, value: string) {
  await ensureSchema();
  await getPool().query(
    "insert into site_settings (key, value) values ($1, $2) on conflict (key) do update set value = $2",
    [key, value],
  );
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate(SETTINGS_CACHE_KEY);
}

export async function getAuthors(): Promise<import("./authors").Author[]> {
  const { cacheGet, cacheSet } = await import("./cache.server");
  const cached = cacheGet<import("./authors").Author[]>("db:authors");
  if (cached) return cached;

  try {
    await ensureSchema();
    const result = await getPool().query<{ data: unknown }>(
      "select data from authors order by (data->>'name') asc",
    );
    if (result.rows.length === 0) {
      const { AUTHORS } = await import("./authors");
      const list = Object.values(AUTHORS);
      cacheSet("db:authors", list, 5 * 60_000);
      return list;
    }
    const list = result.rows.map((r) => r.data as import("./authors").Author);
    cacheSet("db:authors", list, 5 * 60_000);
    return list;
  } catch (error) {
    console.error("Database query failed in getAuthors; using fallback AUTHORS:", error);
    const { AUTHORS } = await import("./authors");
    return Object.values(AUTHORS);
  }
}

export async function upsertAuthor(author: import("./authors").Author) {
  await ensureSchema();
  const id = author.id || author.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const record = { ...author, id };
  await getPool().query(
    `insert into authors (id, data) values ($1, $2)
     on conflict (id) do update set data = $2`,
    [id, JSON.stringify(record)],
  );
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:authors");
  return record;
}

export async function deleteAuthor(id: string) {
  await ensureSchema();
  await getPool().query("delete from authors where id = $1", [id]);
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:authors");
}

export interface ListingClaimRow {
  id: string;
  listingId: string;
  listingName: string;
  userId: string;
  userName: string;
  userEmail: string;
  message: string;
  proofUrl: string;
  adminNote: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  updatedAt: string;
  decidedAt: string | null;
}

export async function createListingClaim(input: {
  listingId: string;
  userId: string;
  message: string;
  proofUrl?: string;
}) {
  await ensureSchema();
  const existing = await getPool().query<{ id: string }>(
    "select id from listing_claims where listing_id = $1 and user_id = $2 and status = 'pending' limit 1",
    [input.listingId, input.userId],
  );
  if (existing.rows[0]) return { ok: true, id: existing.rows[0].id };
  const id = crypto.randomUUID();
  await getPool().query(
    "insert into listing_claims (id, listing_id, user_id, message, proof_url) values ($1, $2, $3, $4, $5)",
    [id, input.listingId, input.userId, input.message, input.proofUrl ?? ""],
  );
  return { ok: true, id };
}

export async function getListingClaims(status = "pending"): Promise<ListingClaimRow[]> {
  await ensureSchema();
  const result = await getPool().query<{
    id: string;
    listing_id: string;
    listing_name: string | null;
    user_id: string;
    user_name: string;
    user_email: string;
    message: string | null;
    proof_url: string | null;
    admin_note: string | null;
    status: ListingClaimRow["status"];
    created_at: Date;
    updated_at: Date;
    decided_at: Date | null;
  }>(
    `
    select
      listing_claims.id,
      listing_claims.listing_id,
      listings.data->>'name' as listing_name,
      listing_claims.user_id,
      users.name as user_name,
      users.email as user_email,
      listing_claims.message,
      listing_claims.proof_url,
      listing_claims.admin_note,
      listing_claims.status,
      listing_claims.created_at,
      listing_claims.updated_at,
      listing_claims.decided_at
    from listing_claims
    join users on users.id = listing_claims.user_id
    left join listings on listings.id = listing_claims.listing_id
    where ($1 = 'all' or listing_claims.status = $1)
    order by listing_claims.created_at desc
    `,
    [status],
  );
  return result.rows.map((row) => ({
    id: row.id,
    listingId: row.listing_id,
    listingName: row.listing_name ?? "Unknown listing",
    userId: row.user_id,
    userName: row.user_name,
    userEmail: row.user_email,
    message: row.message ?? "",
    proofUrl: row.proof_url ?? "",
    adminNote: row.admin_note ?? "",
    status: row.status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    decidedAt: row.decided_at?.toISOString() ?? null,
  }));
}

export async function moderateListingClaim(
  claimId: string,
  action: "approve" | "reject",
  adminNote = "",
) {
  await ensureSchema();
  const claim = await getPool().query<{
    listing_id: string;
    user_id: string;
    status: string;
    owner: string | null;
    listing_name: string | null;
    email: string;
    name: string;
  }>(
    `select c.listing_id, c.user_id, c.status, l.data->>'ownerUserId' as owner, l.data->>'name' as listing_name,
            u.email, u.name
       from listing_claims c
       join users u on u.id = c.user_id
       left join listings l on l.id = c.listing_id
      where c.id = $1`,
    [claimId],
  );
  const row = claim.rows[0];
  if (!row) throw new Error("Claim not found.");
  if (row.status !== "pending") throw new Error("This claim has already been decided.");
  if (action === "approve") {
    if (!row.listing_name) throw new Error("That place no longer exists. Reject the claim instead.");
    if (row.owner && row.owner !== row.user_id) {
      throw new Error("This place already has an owner. Remove them in Places first, then approve.");
    }
  }
  const status = action === "approve" ? "approved" : "rejected";
  await getPool().query(
    "update listing_claims set status = $2, admin_note = $3, decided_at = now(), updated_at = now() where id = $1",
    [claimId, status, adminNote],
  );
  if (action === "approve") {
    await getPool().query(
      `
      update listings
      set data = jsonb_set(
        jsonb_set(data, '{ownerUserId}', to_jsonb($2::text), true),
        '{isVerified}', 'true'::jsonb,
        true
      )
      where id = $1
      `,
      [row.listing_id, row.user_id],
    );
    // Promote the user to business role so they can use the scanner (never demote an admin)
    await getPool().query(
      `update users set app_role = 'business', updated_at = now() where id = $1 and app_role not in ('admin', 'business')`,
      [row.user_id],
    );
    // Anyone else waiting on the same place is turned down
    await getPool().query(
      `update listing_claims set status = 'rejected', admin_note = 'Another claim for this place was approved.',
              decided_at = now(), updated_at = now()
        where listing_id = $1 and status = 'pending' and id <> $2`,
      [row.listing_id, claimId],
    );
    const { cacheInvalidate } = await import("./cache.server");
    cacheInvalidate("db:");
    return { ok: true, email: row.email, name: row.name, listingName: row.listing_name ?? "" };
  }
  return { ok: true, email: "", name: "", listingName: "" };
}

export async function getOwnedListings(userId: string) {
  await ensureSeeded();
  const result = await getPool().query<{ data: unknown }>(
    "select data from listings where data->>'ownerUserId' = $1 order by data->>'name'",
    [userId],
  );
  return result.rows.map((row) => row.data) as import("@/types").Listing[];
}

export async function getOwnedOffers(userId: string) {
  await ensureSeeded();
  const result = await getPool().query<{ data: unknown }>(
    `
    select offers.data
    from offers
    join listings on listings.id = offers.listing_id
    where listings.data->>'ownerUserId' = $1
    order by offers.updated_at desc
    `,
    [userId],
  );
  return result.rows.map((row) => row.data) as import("@/types").Offer[];
}

export async function updateOwnedListing(
  userId: string,
  listingId: string,
  patch: Pick<
    import("@/types").Listing,
    "description" | "openingHours" | "website" | "phone" | "email" | "hours"
  >,
) {
  await ensureSchema();
  const result = await getPool().query<{ data: import("@/types").Listing }>(
    "select data from listings where id = $1 and data->>'ownerUserId' = $2",
    [listingId, userId],
  );
  const listing = result.rows[0]?.data;
  if (!listing) throw new Error("Listing not found or not owned by this account.");
  const next = { ...listing, ...patch };
  await getPool().query("update listings set data = $2, updated_at = now() where id = $1", [
    listingId,
    JSON.stringify(next),
  ]);
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:");
  return next;
}

export async function getMostReadArticleIds(): Promise<string[]> {
  const { cacheGet, cacheSet } = await import("./cache.server");
  const cached = cacheGet<string[]>("most-read");
  if (cached) return cached;
  await ensureSchema();
  const result = await getPool().query<{ id: string }>(
    `select a.id
       from site_analytics v
       join articles a on a.slug = regexp_replace(v.path, '^.*/', '')
      where v.event_type = 'pageview'
        and v.created_at > now() - interval '30 days'
        and v.path like '/%/%'
        and a.status = 'published'
      group by a.id
     having count(*) >= 5
      order by count(*) desc
      limit 8`,
  );
  const ids = result.rows.map((row) => row.id);
  cacheSet("most-read", ids, 15 * 60_000);
  return ids;
}

export async function recordAnalyticsEvent(input: {
  eventType: string;
  path?: string;
  label?: string;
  visitor?: string;
  referrer?: string;
}) {
  await ensureSchema();
  // The same visitor opening the same page again within 30 seconds is a reload or a double fire
  if (input.visitor) {
    const recent = await getPool().query(
      `select 1 from site_analytics
        where visitor = $1 and event_type = $2 and path is not distinct from $3 and label is not distinct from $4
          and created_at > now() - interval '30 seconds'
        limit 1`,
      [input.visitor, input.eventType, input.path ?? null, input.label ?? null],
    );
    if (recent.rowCount) return { ok: true, duplicate: true };
  }
  await getPool().query(
    "insert into site_analytics (event_type, path, label, visitor, referrer) values ($1, $2, $3, $4, $5)",
    [input.eventType, input.path ?? null, input.label ?? null, input.visitor ?? null, input.referrer ?? null],
  );
  return { ok: true };
}

/** Counting starts at midnight in Hull, so "Today" means today. */
export async function getAnalyticsSummary(days?: number) {
  await ensureSchema();
  const since = days
    ? `(date_trunc('day', now() at time zone 'Europe/London') - interval '${Number(days) - 1} days') at time zone 'Europe/London'`
    : "'-infinity'::timestamptz";
  const pool = getPool();
  const [byType, visitors, daily, pages, searches, referrers, totals, firstVisitor] = await Promise.all([
    pool.query<{ event_type: string; count: string }>(
      `select event_type, count(*)::text as count from site_analytics where created_at >= ${since} group by 1`,
    ),
    pool.query<{ count: string }>(
      `select count(distinct (visitor, (created_at at time zone 'Europe/London')::date))::text as count
         from site_analytics where event_type = 'pageview' and visitor is not null and created_at >= ${since}`,
    ),
    pool.query<{ day: string; views: string; visitors: string }>(
      `select to_char((created_at at time zone 'Europe/London')::date, 'YYYY-MM-DD') as day,
              count(*)::text as views, count(distinct visitor)::text as visitors
         from site_analytics
        where event_type = 'pageview' and created_at >= ${days ? since : "now() - interval '90 days'"}
        group by 1 order by 1`,
    ),
    pool.query<{ path: string; count: string; visitors: string }>(
      `select path, count(*)::text as count, count(distinct visitor)::text as visitors
         from site_analytics where event_type = 'pageview' and path is not null and created_at >= ${since}
        group by 1 order by count(*) desc limit 20`,
    ),
    pool.query<{ label: string; count: string }>(
      `select lower(label) as label, count(*)::text as count
         from site_analytics where event_type = 'search' and length(label) > 2 and created_at >= ${since}
        group by 1 order by count(*) desc limit 15`,
    ),
    pool.query<{ referrer: string; count: string }>(
      `select referrer, count(*)::text as count
         from site_analytics where event_type = 'pageview' and referrer is not null and created_at >= ${since}
        group by 1 order by count(*) desc limit 12`,
    ),
    pool.query<{ users: string; subscribers: string }>(
      `select (select count(*)::text from users) as users, (select count(*)::text from newsletter_subscribers) as subscribers`,
    ),
    pool.query<{ first: string | null }>(`select min(created_at)::text as first from site_analytics where visitor is not null`),
  ]);
  const count = (type: string) => Number(byType.rows.find((r) => r.event_type === type)?.count ?? 0);
  return {
    pageviews: count("pageview"),
    searches: count("search"),
    visitors: Number(visitors.rows[0]?.count ?? 0),
    visitorsSince: firstVisitor.rows[0]?.first ?? null,
    daily: daily.rows.map((r) => ({ day: r.day, views: Number(r.views), visitors: Number(r.visitors) })),
    popularPaths: pages.rows.map((r) => ({ label: r.path, count: Number(r.count), visitors: Number(r.visitors) })),
    searchTerms: searches.rows.map((r) => ({ label: r.label, count: Number(r.count) })),
    referrers: referrers.rows.map((r) => ({ label: r.referrer, count: Number(r.count) })),
    totals: {
      users: Number(totals.rows[0]?.users ?? 0),
      subscribers: Number(totals.rows[0]?.subscribers ?? 0),
    },
  };
}

export async function getNewsletterBuilderData() {
  await ensureSeeded();
  const store = await getDatabaseStore();
  return {
    subscribers: store.newsletter.length,
    articles: store.articles
      .filter((article) => article.status === "published")
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, 8),
    events: store.events
      .filter((event) => event.status === "published")
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 8),
    offers: store.offers.filter((offer) => offer.status === "active").slice(0, 8),
    listings: store.listings
      .filter((listing) => listing.isFeatured || listing.isHiddenGem)
      .slice(0, 8),
  };
}

export type NewsletterSegment = "all" | "events" | "offers" | "businesses";
export type NewsletterCampaignStatus = "draft" | "scheduled" | "sent" | "failed";

export interface NewsletterCampaignInput {
  subject: string;
  intro: string;
  segment: NewsletterSegment;
  selected: {
    articles: string[];
    events: string[];
    offers: string[];
    listings: string[];
  };
  html: string;
  text: string;
  status: NewsletterCampaignStatus;
  scheduledFor?: string | null;
  recipientCount?: number;
  sentAt?: string | null;
}

export async function getNewsletterCampaignHistory() {
  await ensureSchema();
  const result = await getPool().query<{
    id: string;
    subject: string;
    intro: string;
    segment: NewsletterSegment;
    status: NewsletterCampaignStatus;
    scheduled_for: string | null;
    recipient_count: number;
    sent_at: string | null;
    created_at: string;
  }>(
    `select id, subject, intro, segment, status, scheduled_for, recipient_count, sent_at, created_at
     from newsletter_campaigns
     order by created_at desc
     limit 20`,
  );

  return result.rows.map((row) => ({
    id: row.id,
    subject: row.subject,
    intro: row.intro,
    segment: row.segment,
    status: row.status,
    scheduledFor: row.scheduled_for,
    recipientCount: Number(row.recipient_count),
    sentAt: row.sent_at,
    createdAt: row.created_at,
  }));
}

export async function saveNewsletterCampaign(
  input: NewsletterCampaignInput,
  id = crypto.randomUUID(),
) {
  await ensureSchema();
  await getPool().query(
    `insert into newsletter_campaigns (
      id, subject, intro, segment, selected, html, plain_text, status, scheduled_for, recipient_count, sent_at
    ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    on conflict (id) do update set
      subject = excluded.subject,
      intro = excluded.intro,
      segment = excluded.segment,
      selected = excluded.selected,
      html = excluded.html,
      plain_text = excluded.plain_text,
      status = excluded.status,
      scheduled_for = excluded.scheduled_for,
      recipient_count = excluded.recipient_count,
      sent_at = excluded.sent_at`,
    [
      id,
      input.subject,
      input.intro,
      input.segment,
      JSON.stringify(input.selected),
      input.html,
      input.text,
      input.status,
      input.scheduledFor || null,
      input.recipientCount ?? 0,
      input.sentAt || null,
    ],
  );
  return id;
}

async function makeUniqueUnsubscribeToken() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = crypto.randomBytes(24).toString("hex");
    const existing = await getPool().query<{ email: string }>(
      "select email from newsletter_subscribers where unsubscribe_token = $1",
      [token],
    );
    if (existing.rowCount === 0) return token;
  }
  return crypto.randomUUID().replaceAll("-", "");
}

export async function getNewsletterRecipients(segment: NewsletterSegment) {
  await ensureSchema();
  const result = await getPool().query<{
    email: string;
    unsubscribe_token: string | null;
  }>(
    `select email, unsubscribe_token
     from newsletter_subscribers
     where $1 = 'all' or segments ? $1
     order by created_at desc`,
    [segment],
  );

  const recipients = [];
  for (const row of result.rows) {
    const token = row.unsubscribe_token ?? (await makeUniqueUnsubscribeToken());
    if (!row.unsubscribe_token) {
      await getPool().query(
        "update newsletter_subscribers set unsubscribe_token = $2 where email = $1",
        [row.email, token],
      );
    }
    recipients.push({ email: row.email, unsubscribeToken: token });
  }

  return recipients;
}

export async function getNewsletterSubscriberSummary() {
  await ensureSchema();
  const result = await getPool().query<{
    email: string;
    unsubscribe_token: string | null;
    segments: string[];
    created_at: string;
  }>(
    `select email, unsubscribe_token, segments, created_at
     from newsletter_subscribers
     order by created_at desc`,
  );

  const subscribers = result.rows.map((row) => ({
    email: row.email,
    hasUnsubscribeToken: Boolean(row.unsubscribe_token),
    segments: Array.isArray(row.segments) ? row.segments : ["all"],
    createdAt: row.created_at,
  }));

  return {
    total: subscribers.length,
    segments: {
      all: subscribers.length,
      events: subscribers.filter((subscriber) => subscriber.segments.includes("events")).length,
      offers: subscribers.filter((subscriber) => subscriber.segments.includes("offers")).length,
      businesses: subscribers.filter((subscriber) => subscriber.segments.includes("businesses"))
        .length,
    },
    subscribers,
  };
}

export async function unsubscribeNewsletterToken(token: string) {
  await ensureSchema();
  const result = await getPool().query<{ email: string }>(
    "delete from newsletter_subscribers where unsubscribe_token = $1 returning email",
    [token],
  );
  if (result.rows[0]?.email) {
    await getPool().query("delete from app_records where collection = 'newsletter' and id = $1", [
      result.rows[0].email,
    ]);
  }
  return result.rows[0]?.email;
}

// ---- Polls ----

export interface PollOption {
  id: string;
  text: string;
  votes: number;
}

export interface PollRow {
  id: string;
  question: string;
  options: PollOption[];
  status: "active" | "closed";
  createdAt: string;
}

function mapPollRow(row: {
  id: string;
  question: string;
  options: PollOption[];
  status: string;
  created_at: string;
}): PollRow {
  return {
    id: row.id,
    question: row.question,
    options: row.options,
    status: row.status as PollRow["status"],
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function getActivePolls(): Promise<PollRow[]> {
  await ensureSchema();
  const r = await getPool().query<{
    id: string;
    question: string;
    options: PollOption[];
    status: string;
    created_at: string;
  }>(
    "select id, question, options, status, created_at from polls where status = 'active' order by created_at desc",
  );
  return r.rows.map(mapPollRow);
}

export async function getAllPolls(): Promise<PollRow[]> {
  await ensureSchema();
  const r = await getPool().query<{
    id: string;
    question: string;
    options: PollOption[];
    status: string;
    created_at: string;
  }>("select id, question, options, status, created_at from polls order by created_at desc");
  return r.rows.map(mapPollRow);
}

export async function getPollById(id: string): Promise<PollRow | undefined> {
  await ensureSchema();
  const r = await getPool().query<{
    id: string;
    question: string;
    options: PollOption[];
    status: string;
    created_at: string;
  }>("select id, question, options, status, created_at from polls where id = $1 limit 1", [id]);
  return r.rows[0] ? mapPollRow(r.rows[0]) : undefined;
}

export async function createPoll(
  id: string,
  question: string,
  optionTexts: string[],
): Promise<void> {
  await ensureSchema();
  const options: PollOption[] = optionTexts.map((text, i) => ({
    id: String(i + 1),
    text,
    votes: 0,
  }));
  await getPool().query("insert into polls (id, question, options) values ($1, $2, $3)", [
    id,
    question,
    JSON.stringify(options),
  ]);
}

export async function voteOnPoll(pollId: string, optionId: string): Promise<PollRow | undefined> {
  await ensureSchema();
  const r = await getPool().query<{
    id: string;
    question: string;
    options: PollOption[];
    status: string;
    created_at: string;
  }>(
    `update polls
     set options = (
       select jsonb_agg(
         case when opt->>'id' = $2
         then jsonb_set(opt, '{votes}', to_jsonb((opt->>'votes')::int + 1))
         else opt end
       )
       from jsonb_array_elements(options) opt
     )
     where id = $1 and status = 'active'
     returning id, question, options, status, created_at`,
    [pollId, optionId],
  );
  return r.rows[0] ? mapPollRow(r.rows[0]) : undefined;
}

export async function setPollStatus(pollId: string, status: "active" | "closed"): Promise<void> {
  await ensureSchema();
  await getPool().query("update polls set status = $2 where id = $1", [pollId, status]);
}

export async function deletePoll(pollId: string): Promise<void> {
  await ensureSchema();
  await getPool().query("delete from polls where id = $1", [pollId]);
}

// ---- Area Guides ----

export interface AreaGuideRow {
  areaKey: string;
  intro: string;
  featuredImage: string;
  updatedAt: string;
}

export async function getAreaGuide(areaKey: string): Promise<AreaGuideRow | undefined> {
  await ensureSchema();
  const r = await getPool().query<{
    area_key: string;
    intro: string;
    featured_image: string;
    updated_at: string;
  }>("select area_key, intro, featured_image, updated_at from area_guides where area_key = $1", [
    areaKey,
  ]);
  const row = r.rows[0];
  if (!row) return undefined;
  return {
    areaKey: row.area_key,
    intro: row.intro,
    featuredImage: row.featured_image,
    updatedAt: row.updated_at,
  };
}

export async function getAllAreaGuides(): Promise<AreaGuideRow[]> {
  await ensureSchema();
  const r = await getPool().query<{
    area_key: string;
    intro: string;
    featured_image: string;
    updated_at: string;
  }>("select area_key, intro, featured_image, updated_at from area_guides order by area_key");
  return r.rows.map((row) => ({
    areaKey: row.area_key,
    intro: row.intro,
    featuredImage: row.featured_image,
    updatedAt: row.updated_at,
  }));
}

export async function upsertAreaGuide(
  areaKey: string,
  intro: string,
  featuredImage: string,
): Promise<void> {
  await ensureSchema();
  await getPool().query(
    `insert into area_guides (area_key, intro, featured_image)
     values ($1, $2, $3)
     on conflict (area_key) do update set intro = $2, featured_image = $3, updated_at = now()`,
    [areaKey, intro, featuredImage],
  );
}

// ---- Listing Updates ----

export interface ListingUpdateRow {
  id: string;
  listingId: string;
  userId: string;
  body: string;
  createdAt: string;
}

export async function getListingUpdates(listingId: string): Promise<ListingUpdateRow[]> {
  await ensureSchema();
  const r = await getPool().query<{
    id: string;
    listing_id: string;
    user_id: string;
    body: string;
    created_at: string;
  }>(
    "select id, listing_id, user_id, body, created_at from listing_updates where listing_id = $1 order by created_at desc",
    [listingId],
  );
  return r.rows.map((row) => ({
    id: row.id,
    listingId: row.listing_id,
    userId: row.user_id,
    body: row.body,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function postListingUpdate(
  id: string,
  listingId: string,
  userId: string,
  body: string,
): Promise<void> {
  await ensureSchema();
  await getPool().query(
    "insert into listing_updates (id, listing_id, user_id, body) values ($1, $2, $3, $4)",
    [id, listingId, userId, body],
  );
}

export async function deleteListingUpdate(id: string, userId: string): Promise<void> {
  await ensureSchema();
  await getPool().query("delete from listing_updates where id = $1 and user_id = $2", [id, userId]);
}

// ---- Web Push subscriptions ----

export async function saveWebPushSubscription(input: {
  userId: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
  segments?: string[];
}): Promise<void> {
  await ensureSchema();
  await getPool().query(
    `insert into web_push_subscriptions (user_id, endpoint, p256dh, auth, segments)
     values ($1, $2, $3, $4, $5)
     on conflict (endpoint) do update set
       user_id = coalesce(excluded.user_id, web_push_subscriptions.user_id),
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       segments = excluded.segments`,
    [input.userId, input.endpoint, input.p256dh, input.auth, input.segments ?? ["all"]],
  );
}

export async function deleteWebPushSubscription(endpoint: string): Promise<void> {
  await ensureSchema();
  await getPool().query("delete from web_push_subscriptions where endpoint = $1", [endpoint]);
}

// ---- Admin: assign listing owner ----

export async function assignListingOwner(listingId: string, userId: string): Promise<void> {
  await ensureSchema();
  const pool = getPool();
  // Set ownerUserId on the listing JSON
  await pool.query(
    `update listings set data = jsonb_set(data, '{ownerUserId}', to_jsonb($2::text)), updated_at = now() where id = $1`,
    [listingId, userId],
  );
  // Promote user to business role (never demote an admin)
  await pool.query(
    `update users set app_role = 'business', updated_at = now() where id = $1 and app_role not in ('admin', 'business')`,
    [userId],
  );
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:");
}

export async function findUserByEmail(
  email: string,
): Promise<{ id: string; name: string; email: string } | null> {
  await ensureSchema();
  const result = await getPool().query<{ id: string; name: string; email: string }>(
    "select id, name, email from users where lower(email) = lower($1) limit 1",
    [email],
  );
  return result.rows[0] ?? null;
}

export async function getRelatedForListing({
  listingId,
  category,
  area,
  name,
  slug,
  relatedArticleIds = [],
}: {
  listingId: string;
  category: string;
  area: string;
  name: string;
  slug: string;
  relatedArticleIds?: string[];
}) {
  try {
    await ensureSeeded();
    const pool = getPool();
    const lowerName = `%${name.toLowerCase().trim()}%`;
    const lowerArea = `%${area.toLowerCase().trim()}%`;

    const [articlesRes, eventsRes, listingsRes] = await Promise.all([
      pool.query<{ data: unknown }>(
        `select data from articles
         where data->>'status' = 'published'
           and (
             id = any($1::text[])
             or strpos(data->>'content', $2 || '"') > 0
             or strpos(data->>'content', $2 || chr(39)) > 0
             or ($3 <> '' and (
               strpos(lower(data->>'title'), $3) > 0
               or strpos(lower(data->>'content'), $3) > 0
             ))
           )
         order by array_position($1::text[], id) nulls last, created_at desc
         limit greatest(3, cardinality($1::text[]))`,
        [relatedArticleIds, `/places/${slug}`, name.toLowerCase().trim()],
      ),
      pool.query<{ data: unknown }>(
        `select data from events
         where data->>'status' = 'published'
           and coalesce(nullif(data->>'endDate', ''), data->>'startDate') >= current_date::text
           and (data->>'category' = $1 or lower(data->>'locationName') ilike $2 or lower(data->>'address') ilike $3)
         order by data->>'startDate' asc, created_at desc limit 3`,
        [category, lowerName, lowerArea],
      ),
      pool.query<{ data: unknown }>(
        `select data from listings
         where id != $1
           and (data->>'category' = $2 or data->>'area' = $3)
         order by case when data->>'category' = $2 and data->>'area' = $3 then 1
                       when data->>'category' = $2 then 2
                       else 3 end asc, created_at desc limit 3`,
        [listingId, category, area],
      ),
    ]);

    return {
      articles: articlesRes.rows.map((r) => r.data) as import("@/types").Article[],
      events: eventsRes.rows.map((r) => r.data) as import("@/types").EventItem[],
      listings: listingsRes.rows.map((r) => r.data) as import("@/types").Listing[],
    };
  } catch (error) {
    console.error("Database query failed in getRelatedForListing; using fallback:", error);
    return { articles: [], events: [], listings: [] };
  }
}

export async function getRelatedForEvent(
  eventId: string,
  category: string,
  locationName: string,
  address: string,
) {
  try {
    await ensureSeeded();
    const pool = getPool();
    const lowerLoc = `%${locationName.toLowerCase().trim()}%`;

    const [eventsRes, venueRes, nearbyRes] = await Promise.all([
      pool.query<{ data: unknown }>(
        `select data from events
         where id != $1 and data->>'status' = 'published'
           and coalesce(nullif(data->>'endDate', ''), data->>'startDate') >= current_date::text
           and (data->>'category' = $2 or lower(data->>'locationName') ilike $3)
         order by data->>'startDate' asc, created_at desc limit 3`,
        [eventId, category, lowerLoc],
      ),
      pool.query<{ data: unknown }>(
        `select data from listings
         where lower(data->>'name') ilike $1
         order by created_at desc limit 1`,
        [lowerLoc],
      ),
      pool.query<{ data: unknown }>(
        `select data from listings
         where data->>'status' = 'published'
           and data->>'category' = any($2)
           and lower(data->>'name') not ilike $1
         order by created_at desc`,
        [lowerLoc, EAT_DRINK_CATEGORIES],
      ),
    ]);

    const venue = venueRes.rows[0]?.data as import("@/types").Listing | undefined;
    const nearby = pickNearbyEatDrink(
      nearbyRes.rows.map((r) => r.data) as import("@/types").Listing[],
      venue?.area,
      address,
    );

    return {
      events: eventsRes.rows.map((r) => r.data) as import("@/types").EventItem[],
      listings: nearby,
    };
  } catch (error) {
    console.error("Database query failed in getRelatedForEvent; using fallback:", error);
    return { events: [], listings: [] };
  }
}

export async function getRelatedForArticle(
  articleId: string,
  category: string,
  subcategory: string,
  title: string,
) {
  try {
    await ensureSeeded();
    const pool = getPool();
    const lowerTitle = `%${title.toLowerCase().trim()}%`;

    const [articlesRes, eventsRes, listingsRes] = await Promise.all([
      pool.query<{ data: unknown }>(
        // Best matches first (same category, then subcategory), topped up with recent stories so the list is never empty
        `select data from articles
         where id != $1 and data->>'status' = 'published'
         order by (data->>'category' = $2)::int * 3
                + (coalesce(data->>'subcategory', '') = $3 and $3 <> '')::int * 2 desc,
                  created_at desc
         limit 3`,
        [articleId, category, subcategory],
      ),
      pool.query<{ data: unknown }>(
        `select data from events
         where data->>'status' = 'published'
           and coalesce(nullif(data->>'endDate', ''), data->>'startDate') >= current_date::text
           and (data->>'category' = $2 or lower(data->>'title') ilike $3)
         order by data->>'startDate' asc, created_at desc limit 2`,
        [category, lowerTitle],
      ),
      pool.query<{ data: unknown }>(
        `select data from listings
         where data->>'category' = $1 or lower(data->>'name') ilike $2
         order by created_at desc limit 2`,
        [category, lowerTitle],
      ),
    ]);

    return {
      articles: articlesRes.rows.map((r) => r.data) as import("@/types").Article[],
      events: eventsRes.rows.map((r) => r.data) as import("@/types").EventItem[],
      listings: listingsRes.rows.map((r) => r.data) as import("@/types").Listing[],
    };
  } catch (error) {
    console.error("Database query failed in getRelatedForArticle; using fallback:", error);
    return {
      articles: seedArticles
        .filter(
          (a) =>
            a.id !== articleId &&
            a.status === "published" &&
            (a.category === category || a.subcategory === subcategory),
        )
        .slice(0, 3),
      events: [],
      listings: [],
    };
  }
}

export async function getOfferById(id: string) {
  try {
    await ensureSeeded();
    const r = await getPool().query<{ data: unknown }>(
      `select data from offers
       where id = $1
         and data->>'status' = 'active'
         and data->>'startDate' <= $2
         and data->>'endDate' >= $2
       limit 1`,
      [id, new Date().toISOString().slice(0, 10)],
    );
    return r.rows[0]?.data as import("@/types").Offer | undefined;
  } catch (error) {
    console.error(`Database query failed in getOfferById(${id}); using seed fallback:`, error);
    return seedOffers.find((o) => o.id === id);
  }
}

export async function getActiveOffers(excludeListingId?: string, limit = 100) {
  try {
    await ensureSeeded();
    const pool = getPool();
    const today = new Date().toISOString().slice(0, 10);
    const sql = excludeListingId
      ? `select o.data, l.slug as listing_slug
         from offers o
         left join listings l on o.listing_id = l.id
         where o.listing_id != $1 and o.data->>'status' = 'active'
           and o.data->>'startDate' <= $2 and o.data->>'endDate' >= $2
         order by o.created_at desc limit $3`
      : `select o.data, l.slug as listing_slug
         from offers o
         left join listings l on o.listing_id = l.id
         where o.data->>'status' = 'active'
           and o.data->>'startDate' <= $1 and o.data->>'endDate' >= $1
         order by o.created_at desc limit $2`;
    const params = excludeListingId ? [excludeListingId, today, limit] : [today, limit];
    const r = await pool.query<{ data: import("@/types").Offer; listing_slug?: string }>(sql, params);
    return r.rows.map((row) => ({
      ...(row.data as import("@/types").Offer),
      listingSlug: row.listing_slug ?? undefined,
    }));
  } catch (error) {
    console.error("Database query failed in getActiveOffers; using seed fallback:", error);
    return seedOffers
      .filter((o) => o.status === "active" && (!excludeListingId || o.listingId !== excludeListingId))
      .slice(0, limit);
  }
}

export type CinemaShowtimes = {
  cinema: string;
  updatedAt: string;
  days: Array<{
    date: string;
    films: Array<{ title: string; posterUrl?: string; formats: Array<{ format: string; times: string[] }> }>;
  }>;
};

export async function getCinemaShowtimes(cinema: string): Promise<CinemaShowtimes | null> {
  try {
    await ensureSeeded();
    const res = await getPool().query<{ data: CinemaShowtimes; updated_at: Date }>(
      "select data, updated_at from cinema_showtimes where cinema = $1",
      [cinema],
    );
    const row = res.rows[0];
    return row ? { ...row.data, updatedAt: row.updated_at.toISOString() } : null;
  } catch (error) {
    console.error("getCinemaShowtimes failed", error);
    return null;
  }
}
