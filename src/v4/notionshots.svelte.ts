/**
 * Screenshots the owner added in Notion (its Screenshots database, read by
 * the Worker: `worker/notion.ts`), put before the ones the site was built
 * with: a picture added there for a screen and a theme is the one shown for
 * them, without a new build of the site. Each says which screen it shows
 * (`dig`, `perform`, … as `docs/screenshots/` names them) and in which theme
 * and skin, by the names the application's picker shows.
 */

import type { Shot } from "../signal/shots";

interface Entry {
  title: string;
  summary: string;
  screen: string | null;
  theme: string | null;
  skin: string | null;
  picture: { src: string; alt: string; width: number | null; height: number | null } | null;
}

export const fromNotion = $state<{ list: Shot[] }>({ list: [] });

/** An entry as a screenshot, or nothing when it does not say enough to be one. */
export function asShot(e: Entry): Shot | null {
  if (!e.picture || !e.screen || !e.theme) return null;
  return {
    src: e.picture.src,
    screen: e.screen.trim().toLowerCase(),
    theme: e.theme.trim(),
    skin: e.skin?.trim() || null,
    shows: e.title,
    alt: e.summary || e.title,
    // A size the Worker could not read lays the picture out as most of them are: wide.
    width: e.picture.width ?? 1600,
    height: e.picture.height ?? 900,
  };
}

let asked = false;

/** Read them once per visit; until they arrive, and if they never do, the site's own are shown. */
export function loadNotionShots(): void {
  if (asked) return;
  asked = true;
  fetch("/api/content?section=screenshots")
    // A refusal's body is read too: one left unread holds the request open.
    .then(async (r) => (r.ok ? ((await r.json()) as { entries?: Entry[] }) : (await r.text(), { entries: [] })))
    .then((r) => (fromNotion.list = (r.entries ?? []).map(asShot).filter((s): s is Shot => !!s)))
    .catch(() => {});
}
