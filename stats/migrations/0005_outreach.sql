-- Outreach (DIRECTIVE: the crew writing to people, from Backstage).
--
-- A campaign is one letter: a subject and a body with {name} in it, the
-- voucher it carries, and how long that voucher is good for. A contact is
-- one person it goes to, with what was minted for them and whether it was
-- sent. A reply is what came back, matched to the campaign by the address
-- it came from.
--
-- The letters themselves are not kept: what is kept is who was written to,
-- when, and what they were given, which is what the crew has to be able to
-- answer later.

CREATE TABLE IF NOT EXISTS outreach_campaign (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  subject     TEXT NOT NULL,
  body        TEXT NOT NULL,
  -- The voucher each contact is given, as worker/voucher.ts makes one.
  edition     TEXT NOT NULL DEFAULT 'pro',
  modules     TEXT,
  percent     INTEGER NOT NULL DEFAULT 100,
  per_contact INTEGER NOT NULL DEFAULT 1,
  -- How long the voucher is good for, in days, from the moment it is sent.
  valid_days  INTEGER NOT NULL DEFAULT 90,
  created     INTEGER NOT NULL,
  by          TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS outreach_contact (
  id       TEXT PRIMARY KEY,
  campaign TEXT NOT NULL,
  email    TEXT NOT NULL,
  name     TEXT NOT NULL DEFAULT '',
  -- queued | sent | failed
  status   TEXT NOT NULL DEFAULT 'queued',
  -- The ids of the vouchers minted for this person, comma-separated.
  vouchers TEXT NOT NULL DEFAULT '',
  sent     INTEGER,
  error    TEXT
);
CREATE INDEX IF NOT EXISTS outreach_contact_campaign ON outreach_contact (campaign, status);
CREATE UNIQUE INDEX IF NOT EXISTS outreach_contact_once ON outreach_contact (campaign, email);

CREATE TABLE IF NOT EXISTS outreach_reply (
  id       TEXT PRIMARY KEY,
  campaign TEXT,
  email    TEXT NOT NULL,
  subject  TEXT NOT NULL DEFAULT '',
  body     TEXT NOT NULL DEFAULT '',
  at       INTEGER NOT NULL,
  seen     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS outreach_reply_at ON outreach_reply (at DESC);
CREATE INDEX IF NOT EXISTS outreach_reply_email ON outreach_reply (email);
