# Sanjal chat

Messaging for Nepal and Nepalis everywhere. This is step 1: sign in with
Google, a chat list, and live one-to-one chats.

What works now:

- Sign in with Google.
- Start a chat with anyone on Sanjal by email address.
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
in as two different people, and message between them.

## Sign-in

People sign in with Google. The page sends them to Google, Google sends
them back with a signed token, and the Worker checks the signature, the
client id and a one-time nonce before starting a session. No client secret
is needed, and no Google script is loaded on the page. People find each
other by email address.

To set it up:

1. In Google Cloud Console, create an OAuth client of type "Web application".
2. Add the app's address under both "Authorized JavaScript origins"
   (`https://<address>`) and "Authorized redirect URIs" (`https://<address>/`,
   with the final slash).
3. Put the client id in `GOOGLE_CLIENT_ID` in `wrangler.toml`.

Phone sign-in with a 6-digit code is still in the code for later. SMS is
not connected, so it only works with `DEV_CODES = "1"`, which shows the code
on screen. That is for testing only: anyone could sign in as any number.

To try Google sign-in locally without a Google client, tests point
`GOOGLE_AUTH_URL` and `GOOGLE_JWKS_URL` (in `.dev.vars`) at a stand-in
server. Never set those two in production.

## Deploy

The app goes to https://chat.sanjal.com. From a computer signed in to
Cloudflare (`npx wrangler login`):

```
cd chat
./deploy.sh
```

The script creates the `sanjal-chat` database the first time, writes its id
into `wrangler.toml`, applies `schema.sql` (safe to repeat) and deploys the
Worker. Commit the `wrangler.toml` change it makes.

## Not in this step

SMS or WhatsApp codes, groups, channels, end-to-end encryption, photos and voice
messages, notifications, typing in Nepali from a Roman keyboard, blocking
and reporting, rate limits beyond the code resend timer.
