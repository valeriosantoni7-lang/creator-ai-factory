CREATE TABLE IF NOT EXISTS subscribers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'left', 'bounced')),
  asked_at INTEGER NOT NULL,      -- when they filled in the form
  confirmed_at INTEGER,           -- when they pressed the button in the email: your proof of consent
  left_at INTEGER
);
CREATE TABLE IF NOT EXISTS deliveries (
  id INTEGER PRIMARY KEY,
  subscriber_id TEXT NOT NULL REFERENCES subscribers (id) ON DELETE CASCADE,
  message TEXT NOT NULL,          -- confirm:<n>, step:<id> or campaign:<id>
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'unsure', 'cancelled')),
  due_at INTEGER NOT NULL,
  tried_at INTEGER,
  tries INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  UNIQUE (subscriber_id, message)  -- the same message can never be queued twice for one person
);
CREATE INDEX IF NOT EXISTS deliveries_due ON deliveries (status, due_at);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  approved_at INTEGER
);
-- Where emails go while MODE is "outbox": nothing leaves, you read them here
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, recipient TEXT NOT NULL, subject TEXT NOT NULL, text TEXT NOT NULL, html TEXT NOT NULL, headers TEXT NOT NULL);
