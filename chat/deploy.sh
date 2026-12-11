#!/usr/bin/env bash
# Deploy Sanjal chat to Cloudflare (https://chat.sanjal.com).
# Needs Node and a Cloudflare sign-in: run `npx wrangler login` once first.
set -euo pipefail
cd "$(dirname "$0")"
WRANGLER="npx --yes wrangler@4"
DB=sanjal-chat

db_id() {
  $WRANGLER d1 list --json | node -e '
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const db = JSON.parse(s).find((d) => d.name === process.argv[1]);
      process.stdout.write(db ? db.uuid : "");
    });' "$DB"
}

ID=$(db_id)
if [ -z "$ID" ]; then
  echo "Creating database $DB..."
  $WRANGLER d1 create "$DB" >/dev/null
  ID=$(db_id)
fi
[ -n "$ID" ] || { echo "Could not find or create the $DB database." >&2; exit 1; }

# Put the real database id in wrangler.toml (replaces the placeholder or an old id).
node -e '
  const fs = require("fs");
  const text = fs.readFileSync("wrangler.toml", "utf8");
  const next = text.replace(/^database_id = "[^"]*".*$/m, `database_id = "${process.argv[1]}"`);
  if (next === text && !text.includes(process.argv[1])) { console.error("database_id line not found in wrangler.toml"); process.exit(1); }
  fs.writeFileSync("wrangler.toml", next);' "$ID"

echo "Applying schema..."
$WRANGLER d1 execute "$DB" --remote --yes --file schema.sql >/dev/null
echo "Deploying..."
$WRANGLER deploy
echo "Done. Open https://chat.sanjal.com"
