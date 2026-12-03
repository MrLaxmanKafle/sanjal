# Sanjal chat

Messaging for Nepal and Nepalis everywhere. This is step 1: sign in with a
phone number, a chat list, and live one-to-one chats.

What works now:

- Sign in with a phone number and a 6-digit code (Nepal first in the country
  list, with the main diaspora countries after it).
- Start a chat with anyone on Sanjal by phone number.
- Messages arrive instantly, with sent and seen ticks and unread counts.
- Messages written with no signal wait on the phone and send themselves, once
  only, when the connection returns.
- English and Nepali interface; Devanagari text works everywhere.
- Small and quick: no framework, no web fonts, about 15 KB compressed.

## Brand

सञ्जाल is सम् (together) + जाल (net): a net that joins people. The logo is
the letter S drawn as one bright thread through the knots of a woven net,
with one gold knot for the person at the centre of their own network.

- `public/icon.svg`: the app icon. `public/logo.svg`: icon with the name.
- `brand/`: source files (light and dark logo, one-colour mark, maskable
  icon, link preview image) and `brand-sheet.png` showing them together.
- Colours: crimson `#C8102E`, blue `#1D3F8F`, gold `#FFC83D`, ink `#16181D`,
  paper `#FBFAF7`.

The PNG icons in `public/` are rendered from the SVGs.

## Install on a phone

The app has a web manifest and a service worker (`public/sw.js`), so
"Add to Home screen" installs it with its own icon and it opens without a
connection. Messages are not cached by the service worker.

## How it is built

One Cloudflare Worker, `sanjal-chat`:

- `src/api.js`: the JSON API under `/api/*`, storing data in a D1 database (`DB`).
- `src/hub.js`: the `Hub` Durable Object, one per person. It holds that
  person's WebSockets open and pushes new messages and read receipts to
  them. It hibernates when idle, so open connections cost nothing.
- `src/worker.js`: the Worker entry.
- `public/`: the app itself (`index.html`, `style.css`, `app.js`, no build step).
- `schema.sql`: the D1 tables. Chats and members are already shaped so
  groups and channels can be added later.

## Run locally

```
cd chat
npx wrangler d1 execute sanjal-chat --local --file schema.sql
npx wrangler dev --local
```

Open the page in two browsers (or one normal and one private window), sign
in with two different numbers, and message between them.

## Sign-in codes

SMS sending is not connected yet. While `DEV_CODES = "1"` in `wrangler.toml`
the code is shown on the sign-in screen instead. That is for testing only:
anyone could sign in as any number, so it must be turned off before real
people use it.

## Deploy (not done yet)

1. `npx wrangler d1 create sanjal-chat`, put the id in `wrangler.toml`, then
   `npx wrangler d1 execute sanjal-chat --remote --file schema.sql`.
2. `npx wrangler deploy`.
3. Attach a domain once we decide where it lives.

## Not in this step

SMS codes, groups, channels, end-to-end encryption, photos and voice
messages, notifications, typing in Nepali from a Roman keyboard, blocking
and reporting, rate limits beyond the code resend timer.
