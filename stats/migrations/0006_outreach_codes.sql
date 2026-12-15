-- Outreach, second part: a gift code made for each recipient (or each
-- recipient's domain) as the letter goes, answers written from Backstage,
-- and which writer drafted the letter.
--
-- gift_mode says what each person is given:
--   lines  -- the first part's: `per_contact` signed lines, held to their address;
--   code   -- one code for them, taken up to `gift_most` times by them (and,
--             with `gift_pass_on`, by friends who name them when they take it);
--   domain -- one code shared by everyone written to at the same domain, taken
--             up to `gift_most` times by anyone there (a free-mail domain such
--             as gmail.com is never shared: those people get their own code);
--   none   -- a letter and nothing else.

ALTER TABLE outreach_campaign ADD COLUMN gift_mode TEXT NOT NULL DEFAULT 'lines';
ALTER TABLE outreach_campaign ADD COLUMN gift_most INTEGER NOT NULL DEFAULT 1;
ALTER TABLE outreach_campaign ADD COLUMN gift_pass_on INTEGER NOT NULL DEFAULT 0;
ALTER TABLE outreach_campaign ADD COLUMN writer TEXT NOT NULL DEFAULT '';

-- The code the contact was given, when the campaign gives codes.
ALTER TABLE outreach_contact ADD COLUMN code TEXT;

-- What the crew answered, from Backstage.
ALTER TABLE outreach_reply ADD COLUMN answered INTEGER;
ALTER TABLE outreach_reply ADD COLUMN answer TEXT;
ALTER TABLE outreach_reply ADD COLUMN answered_by TEXT;
CREATE INDEX IF NOT EXISTS outreach_reply_campaign ON outreach_reply (campaign, at DESC);
