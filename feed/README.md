# Sanjal feed

A text-first social feed for sanjal.com: short posts (up to 500 characters),
replies that form conversation threads, likes, reposts, follows, a
"For you" and a "Following" feed, profiles and people search.
English and Nepali (Devanagari) text both work.

It is one Cloudflare Worker (`sanjal-feed`) with a D1 database bound as `DB`.

- `src/api.js`: the JSON API under `/api/*`
- `src/entry.js`: the Worker entry (serves the page, routes the API)
- `public/`: the page (`index.html`, `style.css`, `app.js`, no build step)
- `schema.sql`: the D1 tables
- `build.py`: bundles everything into `dist/worker.js`, one file that can
  be pasted into the Cloudflare dashboard

## Run locally

```
npx wrangler d1 execute sanjal-feed --local --file feed/schema.sql
python3 feed/build.py
cd feed && npx wrangler dev --local
```

## Deploy (not done yet)

1. Create a D1 database `sanjal-feed` and run `schema.sql` in its console.
2. Create a Worker `sanjal-feed`, paste `dist/worker.js`, bind the database as `DB`.
3. Attach a route or domain once we decide where it lives.

## Not in this first step

Images, notifications, editing posts, blocking/reporting, rate limits on
sign-up and posting, password reset. These are needed before opening it to
the public.
