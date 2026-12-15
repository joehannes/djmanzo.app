-- Insights stopped counting Backstage on 12 December: the crew's own corner
-- is not to show up, even as a number (shared/uncounted.ts). What was
-- counted of it before goes once, here, rather than by a scan of the whole
-- table on every report.
DELETE FROM hits WHERE path = '/backstage' OR path LIKE '/backstage/%';
