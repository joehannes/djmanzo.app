/**
 * Pages Insights never counts, in the browser that would send them or in
 * the Worker that would keep them: Backstage, which is the crew's own
 * corner and is not to show up, even as a number, to anyone reading the
 * site's statistics.
 */
export function uncounted(path: string): boolean {
  return /^\/backstage(\/|$)/.test(path.split(/[?#]/)[0].trim());
}
