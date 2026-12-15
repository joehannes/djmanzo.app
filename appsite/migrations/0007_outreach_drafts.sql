-- Outreach, third part: every draft a writer made, kept, so the crew can
-- see which writers and models do well, and so what a campaign records
-- as its writer is a fact the server holds rather than a word the browser
-- sends.
--
-- A draft is one writer's answer to one request: a letter (`letter`) or an
-- answer to a reply (`answer`). Drafts asked for side by side are one row
-- each. A writer that failed is kept too, with what went wrong in `error`
-- and no text, because how often a writer fails is part of how it does.
--
--   writer  -- the provider's id in `worker/writers.ts` (`openai`, `groq`, ...);
--   model   -- the model that answered, as the provider named it;
--   about, tone -- what the crew asked for (for an answer, `about` is the
--              crew's hint, and `tone` is empty);
--   ms      -- how long the writer took, failures included;
--   chosen  -- 1 once the draft became a campaign's letter or a sent answer;
--   campaign, reply -- what it was chosen for, or drafted against;
--   at      -- Unix seconds, as everywhere in outreach.

CREATE TABLE IF NOT EXISTS outreach_draft (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('letter', 'answer')),
  campaign TEXT,
  reply TEXT,
  writer TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  about TEXT NOT NULL DEFAULT '',
  tone TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  ms INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  chosen INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS outreach_draft_at ON outreach_draft (at DESC);
CREATE INDEX IF NOT EXISTS outreach_draft_writer ON outreach_draft (writer, model, at);
CREATE INDEX IF NOT EXISTS outreach_draft_campaign ON outreach_draft (campaign);
CREATE INDEX IF NOT EXISTS outreach_draft_reply ON outreach_draft (reply);

-- Which writer drafted the answer the crew sent, as `writer:model`, when one did.
ALTER TABLE outreach_reply ADD COLUMN answer_writer TEXT;
