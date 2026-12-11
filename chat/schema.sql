-- Sanjal chat: database schema for Cloudflare D1 (SQLite).
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE COLLATE NOCASE,    -- from Sign in with Google
  google_sub TEXT UNIQUE,              -- Google's permanent id for the account
  phone TEXT UNIQUE,                   -- E.164, for example +9779812345678 (phone sign-in, not used for now)
  name TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

-- One pending sign-in code per phone number. Only a hash of the code is kept.
CREATE TABLE IF NOT EXISTS login_codes (
  phone TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);

-- kind is 'direct' for now; 'group' and 'channel' are planned and fit the same tables.
CREATE TABLE IF NOT EXISTS chats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'direct',
  direct_key TEXT UNIQUE,              -- "<lower user id>:<higher user id>" for direct chats
  last_message_id INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_members (
  chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (chat_id, user_id)
);
CREATE INDEX IF NOT EXISTS chat_members_user ON chat_members(user_id);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  client_id TEXT NOT NULL,             -- made by the sender's device so a retry never sends twice
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, client_id)
);
CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id, id);
