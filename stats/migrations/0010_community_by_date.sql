-- Insights reads what was new in Outboard and Talkback by date
-- (worker/insights.ts: COMMUNITY). Without these it read every post,
-- comment, pack, rating and pack download ever written on each load, so a
-- load cost more the longer the community grew; with them it reads only
-- the rows of the two periods. Each adds one index row per row written.
CREATE INDEX IF NOT EXISTS posts_created ON posts (created);
CREATE INDEX IF NOT EXISTS comments_created ON comments (created);
CREATE INDEX IF NOT EXISTS items_created ON items (created);
CREATE INDEX IF NOT EXISTS ratings_created ON ratings (created);
CREATE INDEX IF NOT EXISTS downloads_at ON downloads (at);
