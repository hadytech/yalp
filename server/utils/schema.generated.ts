/* eslint-disable */
/**
 * GENERATED FILE — do not edit.
 *
 * Produced from db/schema.sql by scripts/build-schema.ts (`npm run schema`).
 * Edit the SQL there; server/utils/schema.test.ts fails if this drifts.
 */
export const SCHEMA_SQL = `-- yalp.uz — the write side.
--
-- Everything a visitor creates lives here. Business records stay in
-- data/businesses/*.yaml, under review in git, because a directory's
-- facts should be auditable and revertable. Opinions are not facts, so
-- reviews go in Postgres.
--
-- Applied automatically. The server runs this file itself the first time
-- the write side is used (server/utils/migrate.ts), so connecting a
-- database is the whole setup — there is no second step on anybody's
-- laptop, and no step to forget.
--
-- By hand, if you would rather:  npm run db:schema
-- Safe to re-run, and tested as such: on a blank database, on one created
-- before these tables existed, and twice in a row (server/db.test.ts).
--
-- Editing this file means running \`npm run schema\` to regenerate the copy
-- the server bundles. server/utils/schema.test.ts fails if you forget.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- people

create table if not exists users (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique,
  -- Shown on reviews. Not the email: nobody's address should be
  -- discoverable by reading the site.
  name        text not null,
  created_at  timestamptz not null default now(),
  -- Set to hide every review this account has written at once, without
  -- deleting anything. Moderation should be reversible.
  blocked_at  timestamptz
);

-- ------------------------------------------------------------------ auth
--
-- Two short-lived token tables. Neither stores the token itself — only a
-- SHA-256 of it. A dump of this database must not let the reader log in
-- as anyone.

create table if not exists login_tokens (
  token_hash  text primary key,
  email       text not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  -- A daily pseudonym for the requesting network, kept only to
  -- rate-limit. Never the address itself — see lib/privacy.ts.
  request_key text
);

create index if not exists login_tokens_email_idx on login_tokens (email, created_at desc);
-- The index on request_key is created further down, with the alter that
-- adds the column: \`create table if not exists\` skips an existing table,
-- so on an upgrade the column does not exist yet at this point.

create table if not exists sessions (
  token_hash  text primary key,
  user_id     uuid not null references users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);

create index if not exists sessions_user_idx on sessions (user_id);

-- --------------------------------------------------------------- reviews

create table if not exists reviews (
  id             uuid primary key default gen_random_uuid(),
  -- Deliberately not a foreign key. Businesses live in YAML, not in this
  -- database, and a slug that stops resolving is a broken listing to fix
  -- rather than a review to silently destroy.
  business_slug  text not null,
  user_id        uuid not null references users (id) on delete cascade,
  rating         smallint not null check (rating between 1 and 5),
  body           text not null check (length(btrim(body)) between 20 and 4000),
  created_at     timestamptz not null default now(),
  edited_at      timestamptz,
  hidden_at      timestamptz,
  -- One review per person per place. This is the whole anti-astroturfing
  -- story and it belongs in the database, where it cannot be forgotten
  -- by a later caller. Editing is an update, not a second row.
  unique (business_slug, user_id)
);

create index if not exists reviews_slug_idx on reviews (business_slug, created_at desc);

-- ----------------------------------------------------------------- votes
--
-- Upvote / downvote on a review, one per person per review. Changing your
-- mind is an update; taking it back is a delete.

-- The voter is one text column, not a user reference: 'u:<uuid>' for a
-- signed-in account, 'a:<author key>' for an anonymous cookie. A vote's
-- author is never joined to, cascaded from or displayed, so it does not
-- need to be two typed nullable columns — it needs to be one value that
-- is either equal to another or not. See the migration further down for
-- how a database created before this reaches the same shape.
create table if not exists votes (
  review_id   uuid not null references reviews (id) on delete cascade,
  voter       text not null,
  value       smallint not null check (value in (-1, 1)),
  created_at  timestamptz not null default now(),
  primary key (review_id, voter)
);

create index if not exists votes_review_idx on votes (review_id);

-- ------------------------------------------------------------ aggregates
--
-- One row per business that has any visible review. Read by the cards and
-- the listing pages, which must not run a per-business query.

create or replace view review_stats as
  select business_slug,
         count(*)::int                        as review_count,
         round(avg(rating)::numeric, 2)::float as rating_avg
    from reviews
   where hidden_at is null
group by business_slug;

-- ------------------------------------------------------- submissions
--
-- A place somebody suggested from the site itself.
--
-- Deliberately NOT the same table as the directory. Business records
-- live in data/businesses/*.yaml, under review in git, because a
-- directory's facts should be auditable and revertable by anyone. This
-- table is the inbox in front of that: anyone can post to it, a
-- maintainer turns the good ones into YAML drafts with
-- \`npm run submissions\`, and the repository stays the source of truth.
--
-- Nothing here is ever rendered on the site. A row is a suggestion, not
-- a listing.

create table if not exists submissions (
  id           uuid primary key default gen_random_uuid(),

  name         text not null check (length(btrim(name)) between 2 and 120),
  -- Nullable, because the composer does not ask for one. A category is
  -- guessed from the name where the name says what the place is, and left
  -- null where it does not — a maintainer assigns it during import. This
  -- is an inbox, not a listing: refusing a shop somebody bothered to tell
  -- us about because a dropdown was not touched is the wrong trade.
  category     text,
  district     text,
  address      text,
  lat          double precision,
  lng          double precision,

  -- Contact details, all optional. A submission with only a name and a
  -- pin is still worth having: the rest can be looked up, the location
  -- cannot.
  phone        text,
  website      text,
  telegram     text,
  instagram    text,

  -- Free text on purpose. Asking someone who is doing you a favour to
  -- fill in a seven-day opening schedule is how a form gets abandoned
  -- halfway. A maintainer normalises this into the real \`hours\` shape.
  hours_note   text,
  comment      text,
  -- How to reach the submitter, if they want to be reachable. Never
  -- shown on the site.
  contact      text,

  -- Set when the submitter happened to be signed in. Not required:
  -- demanding an account before someone may suggest a shop is exactly
  -- the barrier this table exists to remove.
  user_id      uuid references users (id) on delete set null,
  -- A daily pseudonym for the submitting network, kept only to
  -- rate-limit. Never the address itself — see lib/privacy.ts.
  submitter_key text,

  status       text not null default 'pending'
                 check (status in ('pending', 'imported', 'rejected')),
  reviewed_at  timestamptz,
  review_note  text,
  created_at   timestamptz not null default now()
);

create index if not exists submissions_status_idx on submissions (status, created_at);
-- submitter_key's index, likewise, is created with the alter that adds it.

-- ------------------------------------- submissions: photo and first rating
--
-- Adding a place and having an opinion about it are the same act, so the
-- form asks for both. These are additive, so an existing database takes
-- them without a migration step.

alter table submissions add column if not exists rating smallint
  check (rating is null or rating between 1 and 5);

/*
 * The photo, as a base64 data URL, compressed in the browser before it
 * is sent.
 *
 * Deliberately in the row rather than a blob store: a blob store is
 * another account, another key and another bill, and this is a queue
 * rather than a library — \`npm run submissions import\` writes the file
 * into photos-src/ and nulls this column, so a row only carries an
 * image for as long as nobody has looked at it yet. That keeps the
 * table small enough for a free Postgres tier, which holding every
 * photo forever would not.
 */
alter table submissions add column if not exists photo text;

alter table submissions add column if not exists photo_imported_at timestamptz;

-- ======================================================== anonymous writing
--
-- Rating a place and saying why is the whole point of the site, and until
-- now both required an email account. That is backwards: the person who
-- knows which barber is good is not the person who will make a login to
-- say so, and a review nobody writes is worth less than a review signed
-- "Mehmon".
--
-- So a review may be attributed to an account OR to an anonymous author
-- key — the SHA-256 of a random cookie the server minted on the writer's
-- first write. See server/utils/identity.ts for what that key is and is
-- not. Accounts still exist and still mean something: they carry a name
-- across devices and browsers, which a cookie cannot.
--
-- Additive: an existing database takes this without losing a row.

alter table reviews alter column user_id drop not null;
alter table reviews add column if not exists author_key  text;
alter table reviews add column if not exists author_name text;

-- Exactly one author, never both and never neither. Without this an
-- unattributed review is representable, and an unattributed review is
-- one the two uniqueness rules below cannot see.
do $$ begin
  alter table reviews add constraint reviews_one_author
    check ((user_id is null) <> (author_key is null));
exception when duplicate_object then null;
end $$;

-- One review per anonymous author per place, the same rule accounts have
-- had from the start. The existing unique (business_slug, user_id) keeps
-- covering accounts: Postgres treats NULLs as distinct, so anonymous rows
-- do not collide with each other through it.
create unique index if not exists reviews_anon_uniq
  on reviews (business_slug, author_key) where author_key is not null;

-- ------------------------------------------------------------ votes, again
--
-- The primary key was (review_id, user_id), and a nullable column cannot
-- be part of a primary key. Rather than two nullable columns and two
-- partial indexes, a vote's author becomes one text column: 'u:<uuid>'
-- for an account, 'a:<author key>' for a cookie. A vote's identity is
-- never joined to, cascaded from or displayed, so it does not need to be
-- two typed columns — it needs to be one value that is either equal or
-- not.

do $$ begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = current_schema() and table_name = 'votes' and column_name = 'user_id'
  ) then
    alter table votes add column if not exists voter text;
    update votes set voter = 'u:' || user_id where voter is null;
    alter table votes drop constraint if exists votes_pkey;
    alter table votes alter column voter set not null;
    alter table votes drop column user_id;
    alter table votes add primary key (review_id, voter);
  end if;
end $$;

-- An existing database created before the composer has \`not null\` on
-- submissions.category. Dropping it is additive in the direction that
-- matters: every row that satisfied the old rule still satisfies this one.
alter table submissions alter column category drop not null;

-- Which city a suggestion is for. Absent on rows filed before the
-- directory covered more than one, which is exactly what the default
-- means: they were all Tashkent.
alter table submissions add column if not exists city text not null default 'toshkent';

-- ------------------------------------------------- approving from the site
--
-- A fourth state: \`published\`.
--
-- \`imported\` means a maintainer ran \`npm run submissions\` on a laptop and
-- the place is now a YAML file in git. That is still the destination for
-- anything worth keeping — the directory's facts belong under review.
-- But it needs a terminal, a checkout and a connection string, which
-- means in practice suggestions sat in this table for as long as nobody
-- was at a desk.
--
-- \`published\` is the same decision made from a phone: the row is served
-- as a real listing straight from here. \`npm run submissions import\`
-- still moves it into YAML later and flips it to \`imported\`, at which
-- point the file is the source and this row stops being served.
do $$ begin
  alter table submissions drop constraint if exists submissions_status_check;
  alter table submissions add constraint submissions_status_check
    check (status in ('pending', 'published', 'imported', 'rejected'));
end $$;

-- The URL a published suggestion is served at. Unique across suggestions;
-- collisions with a YAML listing are resolved when the slug is assigned.
alter table submissions add column if not exists slug text;
create unique index if not exists submissions_slug_uniq
  on submissions (slug) where slug is not null;

-- Who decided, so a queue worked by more than one person still says who
-- did what. Null for rows decided by the import script.
alter table submissions add column if not exists reviewed_by text;

-- ============================================================= pseudonyms
--
-- Addresses are no longer stored. Rate limiting needs to recognise a
-- repeat caller within a day; it does not need to know which network they
-- are on, and a column that knows is a log of who read what — the record
-- that gets demanded later, and the one a directory of opinions must not
-- be able to hand over.
--
-- What replaces it is HMAC(secret, day || ':' || address), rotated daily,
-- with the secret outside the database. A stolen dump is a column of
-- noise. See lib/privacy.ts.
--
-- The old columns are dropped rather than converted: there is no key that
-- can turn a stored address into the new form without first holding the
-- address, and keeping them "just in case" is how a privacy change
-- becomes a rename.

-- The new columns are declared in the table definitions above, so all
-- this has to do is take the old ones away from a database created
-- before them. They are dropped rather than converted: no key can turn a
-- stored address into the new form without first holding the address, and
-- keeping them "just in case" is how a privacy change becomes a rename.
alter table submissions  add  column if not exists submitter_key text;
alter table submissions  drop column if exists submitted_ip;
alter table login_tokens add  column if not exists request_key text;
alter table login_tokens drop column if exists request_ip;

drop index if exists submissions_ip_idx;
drop index if exists login_tokens_ip_idx;
create index if not exists submissions_key_idx  on submissions  (submitter_key, created_at desc);
create index if not exists login_tokens_key_idx on login_tokens (request_key, created_at desc);

-- Anonymous reviews are rate limited per author key and per day, which
-- needs the same index accounts already have.
-- The writer's daily pseudonym, kept only to throttle. Separate from
-- author_key, which is durable and identifies the author to themselves;
-- this one is unrecognisable tomorrow and identifies nothing.
alter table reviews add column if not exists writer_key text;

create index if not exists reviews_author_idx on reviews (author_key, created_at desc);
create index if not exists reviews_writer_idx on reviews (writer_key, created_at desc);

-- ===================================================== reports and owners
--
-- Two things a directory of opinions needs once it has readers: a way to
-- say "this review should not be here", and a way for the business being
-- reviewed to answer. Both are additive.

-- ---------------------------------------------------------------- reports
--
-- A reader flags a review. Nothing happens automatically: a flag is a
-- request for a person to look, never a verdict. Auto-hiding at N flags
-- would hand every competitor a button that deletes a rival's reviews,
-- which is the abuse this table exists to *reduce*.
--
-- The reporter is the same single text value votes use, 'u:<uuid>' or
-- 'a:<author key>', so no account is needed and nothing here is joined
-- to a person. One report per reporter per review is the primary key.

create table if not exists review_reports (
  review_id   uuid not null references reviews (id) on delete cascade,
  reporter    text not null,
  reason      text not null check (reason in ('spam', 'offensive', 'fake', 'personal', 'other')),
  note        text check (note is null or length(note) <= 300),
  created_at  timestamptz not null default now(),
  -- Today's network pseudonym, kept only to throttle. See lib/privacy.ts.
  writer_key  text,
  -- Null while open. 'hidden' = the review was taken down because of this;
  -- 'dismissed' = a person looked and left it up.
  resolved_at timestamptz,
  resolution  text check (resolution is null or resolution in ('hidden', 'dismissed')),
  primary key (review_id, reporter)
);

create index if not exists review_reports_open_idx
  on review_reports (created_at) where resolved_at is null;
create index if not exists review_reports_reporter_idx
  on review_reports (reporter, created_at desc);
create index if not exists review_reports_writer_idx
  on review_reports (writer_key, created_at desc);

-- ------------------------------------------------------------ owner claims
--
-- "This is my business." Requires an account (an owner who cannot be
-- contacted cannot be verified), and is approved by a maintainer from the
-- queue, who sees the proof the claimant gave and their address.
--
-- Not self-service on purpose: the page that lets anybody become the
-- "owner" of a competitor and answer its reviews in the owner's voice is
-- worse than no replies at all.

create table if not exists owner_claims (
  id             uuid primary key default gen_random_uuid(),
  business_slug  text not null,
  user_id        uuid not null references users (id) on delete cascade,
  -- "Ega", "Menejer", ... — shown beside the reply.
  role           text check (role is null or length(role) <= 40),
  -- How a maintainer can check: a phone that matches the listing, a
  -- Telegram handle, a link to the business's own page. Never shown.
  proof          text not null check (length(btrim(proof)) between 5 and 500),
  status         text not null default 'pending'
                   check (status in ('pending', 'approved', 'rejected', 'revoked')),
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  decided_by     text,
  decision_note  text
);

-- One live claim per person per place. A rejected or revoked one does not
-- count, so a person can try again with better proof.
create unique index if not exists owner_claims_live_uniq
  on owner_claims (business_slug, user_id) where status in ('pending', 'approved');
create index if not exists owner_claims_status_idx on owner_claims (status, created_at);

-- ----------------------------------------------------------------- replies
--
-- One reply per review, from an approved owner of that business. Editing
-- is an update. The reply is shown only while the author still holds an
-- approved claim, so revoking a claim silences their replies at once
-- without deleting anything.

create table if not exists review_replies (
  review_id   uuid primary key references reviews (id) on delete cascade,
  user_id     uuid not null references users (id) on delete cascade,
  body        text not null check (length(btrim(body)) between 5 and 2000),
  created_at  timestamptz not null default now(),
  edited_at   timestamptz,
  hidden_at   timestamptz
);

create index if not exists review_replies_user_idx on review_replies (user_id);

-- ------------------------------------------------------------- rate limits
--
-- Request counters for the per-minute limit on the endpoints that can be
-- abused (sending mail, the admin token, fetching URLs, every write). A
-- serverless host runs many instances, so an in-memory counter on each lets
-- a parallel burst through; this one is shared and exact.
--
-- \`k\` is a daily pseudonym of the caller's address (lib/privacy.ts), never
-- the address. Rows older than a few minutes are useless and are deleted by
-- the requests themselves. UNLOGGED: a crash may lose the counters, which
-- merely forgives a minute; it is not worth the write-ahead log.

create unlogged table if not exists rate_hits (
  k       text   not null,
  class   text   not null,
  minute  bigint not null,
  n       int    not null default 0,
  primary key (k, class, minute)
);

create index if not exists rate_hits_minute_idx on rate_hits (minute);
`

/** SHA-256 of the SQL above, used to skip a migration that already ran. */
export const SCHEMA_DIGEST = 'fb8b8c16680786f7c67a2f64a5714bfdaed2ac9d4c60da2e1856cf4f3b1f80bc'
