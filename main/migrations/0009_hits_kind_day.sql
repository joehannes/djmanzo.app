-- Insights reads pages, words and presses by kind first, then by day
-- (worker/insights.ts: PAGES and TEXT). With this index those read only the
-- rows of their kinds in the period, not every row of every kind; it adds
-- one index row for each visit's row written.
CREATE INDEX IF NOT EXISTS hits_kind_day ON hits (kind, day);
