/**
 * The site as a search engine, a link preview or a reader without script
 * sees it. The Signal Path is painted in the browser; every page with an
 * address of its own (the map, Outboard's items and makers, Talkback's
 * communities and posts, the site's own pages, the blog) is also rendered
 * here, into the same `index.html`: its own title, description, canonical
 * address, Open Graph and Twitter tags, structured data (JSON-LD), and its
 * real words and links in `<main id="static">`. The page's script takes that
 * away and opens the same place in the painting; the blog, which the Signal
 * Path does not show, stays a page to read.
 *
 * Nothing here is personal: it renders as a visitor nobody knows. What is
 * held for the crew, pending or removed answers 404 (410 once removed) and
 * asks not to be indexed. `/robots.txt` and `/sitemap.xml` list only what
 * anyone may read.
 */

import { COMING_KINDS, LISTED_KINDS } from "../shared/outboard";
import { COMMUNITIES, COMMUNITY_BY_ID } from "../shared/talkback";
import { escapeHtml as esc, legalHtml } from "../shared/legal";
import * as notion from "./notion";
import { legalIn, type LegalPage } from "../shared/legalwords";
import { LANG_INFO } from "../src/v4/i18n/strings";
import { markdown as talkMarkdown } from "../shared/markdown";
import { areaOf, carriedBy } from "../shared/facts";
import { EDITION_INFO, NAMED, TRIAL_DAYS, listPrice } from "../shared/catalog";
import { COLS, MARKS, PRICES, RIVAL_PAGES, dollars, isRivalSlug, type Col } from "../shared/rivals";
import { COMPARE, RIVALS, ROWS } from "../src/v4/i18n/compare";
import { PRICING } from "../src/v4/i18n/pricing";
import { fill } from "../src/v4/i18n/sections";
import { BUILT_IN, type BuiltInLang, type PackLang } from "../src/v4/i18n/strings";
import { markdown as blogMarkdown } from "../src/lib/markdown";
import { SUBTITLE } from "../src/signal/auxiliary/routes";
import { SEO_LANGS, factsIn, isLang, seoOf, type Lang } from "../src/v4/i18n/seo";
import { REQUIREMENTS, type RequirementWords } from "../src/v4/i18n/requirements";
import { REQUIREMENTS_PACKED } from "../src/v4/i18n/requirements-packs";
import type { AppEnv } from "./env";
import { HttpError, SECURITY_HEADERS } from "./http";
import * as blog from "./blog";
import * as releaseNotes from "./notes";
import * as community from "./community";
import * as market from "./market";
import * as people from "./people";
import * as talkback from "./talkback";

const SITE = "djmanzo";
const SHARE_IMAGE = "/shots/share.jpg";

/** What one page says about itself. */
export interface Page {
  status: number;
  title: string;
  description: string;
  /** Its canonical address: a path, with `?lang=` for a blog post in another language. */
  path: string;
  type?: "website" | "article" | "profile";
  /** Not to be indexed: a page that is not there, or not public. */
  noindex?: boolean;
  lang?: string;
  /** Other languages of the same page, for `hreflang`. */
  alternates?: { lang: string; path: string }[];
  jsonld: Record<string, unknown>[];
  /** The page's words, as HTML, for `<main id="static">`. */
  body: string;
}

// --- Writing it into the page -------------------------------------------------------

/** JSON for a `<script>` block: no `<`, `>` or `&` survive to end it early, nor the two line separators. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** Words for a description: Markdown's marks taken off, one line, at most `n` characters, cut at a word. */
export function plain(text: string, n = 160): string {
  const flat = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (flat.length <= n) return flat;
  const cut = flat.slice(0, n - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), n * 0.6)).trimEnd()}…`;
}

/** The page's head, as the template's `<!--seo-->` block is replaced by it. */
function head(page: Page, origin: string): string {
  const url = origin + page.path;
  const title = page.title;
  const lines = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    page.noindex ? `<meta name="robots" content="noindex" />` : `<link rel="canonical" href="${esc(url)}" />`,
    ...(page.alternates ?? []).map((a) => `<link rel="alternate" hreflang="${esc(a.lang)}" href="${esc(origin + a.path)}" />`),
    `<meta property="og:site_name" content="${SITE}" />`,
    `<meta property="og:type" content="${page.type ?? "website"}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(origin + SHARE_IMAGE)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${esc(origin + SHARE_IMAGE)}" />`,
    ...page.jsonld.map((j) => `<script type="application/ld+json">${jsonForScript({ "@context": "https://schema.org", ...j })}</script>`),
  ];
  return lines.join("\n    ");
}

/** `index.html` with this page in it: its head between `<!--seo-->` and `<!--/seo-->`, its words before the app. */
export function render(template: string, page: Page, origin: string): string {
  const open = template.indexOf("<!--seo-->");
  const close = template.indexOf("<!--/seo-->");
  if (open < 0 || close < open) throw new Error("index.html has lost its <!--seo--> block");
  const withHead = template.slice(0, open) + head(page, origin) + template.slice(close + "<!--/seo-->".length);
  const lang = page.lang ?? "en";
  const rtl = isLang(lang) && LANG_INFO[lang]?.rtl;
  return withHead
    .replace(/<html lang="[^"]*">/, `<html lang="${esc(lang)}"${rtl ? ' dir="rtl"' : ""}>`)
    .replace(/<div id="(app|signal)"><\/div>/, (mount) => `<main id="static">\n${frame(page.body, isLang(lang) ? lang : "en")}\n</main>\n    ${mount}`);
}

/** Every page's way about: home, the sends, the blog; and the site's own pages. */
function frame(body: string, lang: Lang): string {
  const w = seoOf(lang).frame;
  return [
    `<nav aria-label="${esc(w.site)}"><a href="${inLang("/", lang)}">djmanzo</a> · <a href="/outboard">Outboard</a> · <a href="/talkback">Talkback</a> · <a href="/blog">Blog</a></nav>`,
    body,
    `<footer><a href="${inLang("/imprint", lang)}">${esc(w.imprint)}</a> · <a href="${inLang("/terms", lang)}">${esc(w.terms)}</a> · <a href="${inLang("/rules", lang)}">${esc(w.rules)}</a> · <a href="${inLang("/privacy", lang)}">${esc(w.privacy)}</a></footer>`,
  ].join("\n");
}

/** A page's address in a language: the plain path for English, `?lang=` for the others. */
const inLang = (path: string, lang: Lang) => (lang === "en" ? path : `${path}?lang=${lang}`);

/** The same page in every language the site speaks, and the one a search engine offers anyone else. */
const everyLanguage = (path: string) => [...SEO_LANGS.map((l) => ({ lang: l as string, path: inLang(path, l) })), { lang: "x-default", path }];

const iso = (ms: number) => new Date(ms).toISOString();

function crumbs(origin: string, trail: [string, string][]): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: origin + path })),
  };
}

function notFound(path: string, status = 404): Page {
  return {
    status,
    title: `Not here — ${SITE}`,
    description: "This page is not here, or not any more.",
    path,
    noindex: true,
    jsonld: [],
    body: `<h1>Not here</h1>\n<p>This page is not here${status === 410 ? " any more: it was removed, with reasons given to the person who wrote it" : ""}.</p>`,
  };
}

/** A page whose data turns out not to exist answers as such; any other failure is the caller's. */
async function orMissing(path: string, build: () => Promise<Page>): Promise<Page> {
  try {
    return await build();
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return notFound(path);
    throw e;
  }
}

// --- System requirements ------------------------------------------------------------------

/** The requirements in `lang`: the page's own languages from `requirements.ts`, the packs' from theirs. */
const requirementsIn = (lang: Lang): RequirementWords => ((BUILT_IN as readonly string[]).includes(lang) ? REQUIREMENTS[lang] : REQUIREMENTS_PACKED[lang as PackLang]) ?? REQUIREMENTS.en;

/** What the shipped programs need, for a search engine: the same figures the page's section states. */
const SOFTWARE_NEEDS = {
  operatingSystem: "macOS 10.15+ (Intel), macOS 11+ (Apple silicon), Windows 10+ (64-bit), Linux x86-64 with glibc 2.35+ (Ubuntu 22.04+)",
  processorRequirements: "64-bit, 2 cores minimum (x86-64 or Apple silicon); 4 cores recommended",
  memoryRequirements: "8 GB minimum, 16 GB recommended",
  storageRequirements: "3 GB free minimum, 10 GB recommended",
  softwareRequirements: "WebView2 on Windows; WebKitGTK 4.1 on Linux",
};

const SYSTEM_NAMES = { mac: "macOS", windows: "Windows", linux: "Linux" } as const;

/** `/system-requirements`: the home page's section on its own address, so "djmanzo system requirements" finds it. */
function requirementsPage(origin: string, lang: Lang): Page {
  const w = requirementsIn(lang);
  const path = inLang("/system-requirements", lang);
  const rows = (Object.keys(w.rows) as (keyof RequirementWords["rows"])[]).map((id) => w.rows[id]);
  return {
    status: 200,
    title: `djmanzo — ${w.eyebrow}: macOS, Windows, Linux`,
    description: w.lead,
    path,
    lang,
    alternates: everyLanguage("/system-requirements"),
    jsonld: [
      { "@type": "SoftwareApplication", name: SITE, applicationCategory: "MultimediaApplication", url: `${origin}/`, inLanguage: lang, ...SOFTWARE_NEEDS },
      crumbs(origin, [[SITE, inLang("/", lang)], [w.eyebrow, path]]),
    ],
    body: [
      `<h1>djmanzo: ${esc(w.eyebrow)}</h1>`,
      `<p>${esc(w.lead)}</p>`,
      `<h2>${esc(w.hw)}</h2>`,
      `<table><thead><tr><th></th><th>${esc(w.useful)}</th><th>${esc(w.reliable)}</th></tr></thead><tbody>`,
      ...rows.map(([label, useful, reliable]) => `<tr><th>${esc(label)}</th><td>${esc(useful)}</td><td>${esc(reliable)}</td></tr>`),
      `</tbody></table>`,
      `<h2>${esc(w.bySystem)}</h2>`,
      ...(["mac", "windows", "linux"] as const).map((os) => `<h3>${SYSTEM_NAMES[os]}</h3><p><b>${esc(w.useful)}:</b> ${esc(w.os[os].useful)}. <b>${esc(w.reliable)}:</b> ${esc(w.os[os].reliable)}.</p><p>${esc(w.os[os].note)}</p>`),
      `<ul>${w.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`,
      // The site's own words, with their own <b>.
      `<p>${w.measured}</p>`,
      `<p><a href="${inLang("/", lang)}#download">djmanzo</a></p>`,
    ].join("\n"),
  };
}

// --- The pages ------------------------------------------------------------------------

function home(env: AppEnv, origin: string, lang: Lang): Page {
  const free = EDITION_INFO.hobbyist;
  const w = seoOf(lang);
  const said = factsIn(lang);
  const link = (path: string, [name, about]: [string, string]) => `<li><a href="${inLang(path, lang)}">${esc(name)}</a> — ${esc(about)}</li>`;
  return {
    status: 200,
    title: w.title,
    description: w.description,
    path: inLang("/", lang),
    lang,
    alternates: everyLanguage("/"),
    jsonld: [
      { "@type": "WebSite", name: SITE, url: `${origin}/`, inLanguage: lang },
      {
        "@type": "SoftwareApplication",
        name: SITE,
        applicationCategory: "MultimediaApplication",
        ...SOFTWARE_NEEDS,
        description: said.status,
        url: `${origin}/`,
        image: origin + SHARE_IMAGE,
        downloadUrl: env.DOWNLOAD_BASE ? new URL(env.DOWNLOAD_BASE, origin).href : undefined,
        // Only what anyone can have today: the Hobbyist edition, free for ever.
        offers: { "@type": "Offer", name: `${free.name} edition`, description: free.tagline, price: "0", priceCurrency: "USD" },
      },
    ],
    body: [
      `<h1>djmanzo</h1>`,
      `<p>${esc(w.lead)}</p>`,
      `<p>${esc(said.status)}</p>`,
      `<h2>${esc(w.does)}</h2>`,
      // Only what ships, in the facts' own words: what is planned is not offered to a search engine as done.
      `<ul>${said.facts.filter((f) => f.status === "shipped").map((f) => `<li><b>${esc(f.name)}.</b> ${esc(f.about)}</li>`).join("")}</ul>`,
      `<h2>${esc(w.beside)}</h2>`,
      `<ul>`,
      link("/pricing", w.links.pricing),
      // The marketplace and the forum are in the language their people write in.
      `<li><a href="/outboard">Outboard</a> — ${esc(w.links.outboard[1])}</li>`,
      `<li><a href="/talkback">Talkback</a> — ${esc(w.links.talkback[1])}</li>`,
      `<li><a href="/blog">${esc(w.links.blog[0])}</a> — ${esc(w.links.blog[1])}</li>`,
      link("/features", w.links.features),
      `<li><a href="${inLang("/system-requirements", lang)}">${esc(requirementsIn(lang).eyebrow)}</a> — ${esc(requirementsIn(lang).title)}</li>`,
      ...Object.entries(RIVAL_PAGES).map(([slug, name]) => `<li><a href="${inLang(`/compare/${slug}`, carriedIn(lang))}">${esc(fill(COMPARE[carriedIn(lang)].vs, { name }))}</a></li>`),
      `<li><a href="${inLang("/compare", carriedIn(lang))}">${esc(COMPARE[carriedIn(lang)].eyebrow)}</a> — ${esc(COMPARE[carriedIn(lang)].lead)}</li>`,
      link("/wishes", w.links.wishes),
      link("/account", w.links.account),
      env.DOWNLOAD_BASE ? `<li><a href="${esc(new URL(env.DOWNLOAD_BASE, origin).href)}">${esc(w.download)}</a></li>` : "",
      `</ul>`,
    ].join("\n"),
  };
}

const kindName = (kind: string) => ({ theme: "theme", skin: "skin", visuals: "visuals pack" })[kind] ?? kind;
const stars = (mean: number | null, count: number) => (count ? `${mean!.toFixed(1)} ★ from ${count} rating${count === 1 ? "" : "s"}` : "not rated yet");

async function outboard(env: AppEnv, origin: string): Promise<Page> {
  const cards = env.DB ? await market.listing(env) : [];
  return {
    status: 200,
    title: `Outboard — themes, skins and visuals for ${SITE}`,
    description: SUBTITLE.outboard,
    path: "/outboard",
    jsonld: [
      {
        "@type": "CollectionPage",
        name: "Outboard",
        description: SUBTITLE.outboard,
        url: `${origin}/outboard`,
        mainEntity: { "@type": "ItemList", itemListElement: cards.slice(0, 100).map((c, i) => ({ "@type": "ListItem", position: i + 1, url: `${origin}/outboard/${c.id}`, name: c.name })) },
      },
      crumbs(origin, [[SITE, "/"], ["Outboard", "/outboard"]]),
    ],
    body: [
      `<h1>Outboard</h1>`,
      `<p>${esc(SUBTITLE.outboard)}</p>`,
      ...LISTED_KINDS.map((k) => {
        const of = cards.filter((c) => c.kind === k.kind);
        return `<h2>${esc(k.name)}</h2>\n<p>${esc(k.what)}</p>\n${of.length ? `<ul>${of.map((c) => `<li><a href="/outboard/${esc(c.id)}">${esc(c.name)}</a> by ${esc(c.author)} — ${esc(stars(c.rating.mean, c.rating.count))}</li>`).join("")}</ul>` : "<p>None listed yet.</p>"}`;
      }),
      `<h2>Coming</h2>`,
      `<ul>${COMING_KINDS.map((k) => `<li><b>${esc(k.name)}</b> — ${esc(k.what)}</li>`).join("")}</ul>`,
    ].join("\n"),
  };
}

async function outboardItem(env: AppEnv, origin: string, id: string): Promise<Page> {
  const path = `/outboard/${encodeURIComponent(id)}`;
  if (!env.DB) return notFound(path);
  return orMissing(path, async () => {
    const it = await market.item(env, id, null, false);
    const kind = kindName(it.kind);
    const description = plain(it.description || `A ${kind} for djmanzo, by ${it.author}. Free, under ${it.licence}.`);
    const reviews = (it.reviews as { stars: number; review: string; created: number }[]).filter((r) => r.review);
    return {
      status: 200,
      title: `${it.name} — a ${kind} for ${SITE}, by ${it.author}`,
      description,
      path,
      jsonld: [
        {
          "@type": "CreativeWork",
          name: it.name,
          description,
          url: origin + path,
          genre: kind,
          author: { "@type": "Person", name: it.author, url: `${origin}/outboard/maker/${encodeURIComponent(it.owner)}` },
          license: it.licence,
          version: it.version ?? undefined,
          dateModified: iso(it.updated),
          isAccessibleForFree: true,
          ...(it.rating.count
            ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(it.rating.mean!.toFixed(2)), ratingCount: it.rating.count, bestRating: 5, worstRating: 1 } }
            : {}),
        },
        crumbs(origin, [[SITE, "/"], ["Outboard", "/outboard"], [it.name, path]]),
      ],
      body: [
        `<h1>${esc(it.name)}</h1>`,
        `<p>A ${esc(kind)} for djmanzo, by <a href="/outboard/maker/${esc(encodeURIComponent(it.owner))}">${esc(it.author)}</a> · ${esc(it.licence)}${it.version ? ` · version ${esc(it.version)}` : ""} · ${esc(stars(it.rating.mean, it.rating.count))}</p>`,
        it.description ? `<p>${esc(it.description)}</p>` : "",
        `<p>Free. In djmanzo: Settings → From packs → Browse packs…, add <code>${esc(origin)}/api/outboard/packs.json</code>, and install it from there. djmanzo checks it again before it does.</p>`,
        `<h2>Versions</h2>`,
        `<ul>${(it.versions as unknown as { version: string; changelog: string }[]).map((v) => `<li>${esc(v.version)}${v.changelog ? ` — ${esc(v.changelog)}` : ""}</li>`).join("")}</ul>`,
        reviews.length ? `<h2>What people say</h2>\n<ul>${reviews.map((r) => `<li>${"★".repeat(r.stars)} ${esc(r.review)}</li>`).join("")}</ul>` : "",
      ].join("\n"),
    };
  });
}

async function outboardMaker(env: AppEnv, origin: string, uid: string): Promise<Page> {
  const path = `/outboard/maker/${encodeURIComponent(uid)}`;
  if (!env.DB) return notFound(path);
  const m = await market.maker(env, uid);
  if (!m.name || !m.items.length) return notFound(path);
  return {
    status: 200,
    title: `${m.name} — a maker in Outboard, for ${SITE}`,
    description: plain(m.about || `${m.items.length} free pack${m.items.length === 1 ? "" : "s"} for djmanzo by ${m.name}.`),
    path,
    type: "profile",
    jsonld: [
      { "@type": "ProfilePage", url: origin + path, mainEntity: { "@type": "Person", name: m.name, description: m.about || undefined } },
      crumbs(origin, [[SITE, "/"], ["Outboard", "/outboard"], [m.name, path]]),
    ],
    body: [
      `<h1>${esc(m.name)}</h1>`,
      m.about ? `<p>${esc(m.about)}</p>` : "",
      `<ul>${m.items.map((c) => `<li><a href="/outboard/${esc(c.id)}">${esc(c.name)}</a> — a ${esc(kindName(c.kind))}</li>`).join("")}</ul>`,
      (m.links as { url: string; platform: string }[]).length
        ? `<p>Support ${esc(m.name)}: ${(m.links as { url: string; platform: string }[]).map((l) => `<a href="${esc(l.url)}" rel="nofollow ugc noopener noreferrer">${esc(l.platform)}</a>`).join(" · ")}</p>`
        : "",
    ].join("\n"),
  };
}

const postLine = (p: { id: string; title: string; author: string; comments: number }) =>
  `<li><a href="/talkback/${esc(p.id)}">${esc(p.title)}</a> — ${esc(p.author)}, ${p.comments} comment${p.comments === 1 ? "" : "s"}</li>`;

async function talkbackHome(env: AppEnv, origin: string): Promise<Page> {
  const communities = env.DB ? await talkback.communities(env) : COMMUNITIES.map((c) => ({ ...c, posts: 0 }));
  const recent = env.DB ? (await talkback.posts(env, { sort: "hot" })).slice(0, 30) : [];
  const groups = [...new Set(communities.map((c) => c.group))];
  return {
    status: 200,
    title: `Talkback — the DJs' discussion space, at ${SITE}`,
    description: SUBTITLE.talkback,
    path: "/talkback",
    jsonld: [{ "@type": "CollectionPage", name: "Talkback", description: SUBTITLE.talkback, url: `${origin}/talkback` }, crumbs(origin, [[SITE, "/"], ["Talkback", "/talkback"]])],
    body: [
      `<h1>Talkback</h1>`,
      `<p>${esc(SUBTITLE.talkback)}</p>`,
      ...groups.map(
        (g) =>
          `<h2>${esc(g)}</h2>\n<ul>${communities
            .filter((c) => c.group === g)
            .map((c) => `<li><a href="/talkback/c/${esc(c.id)}">${esc(c.name)}</a> — ${esc(c.about)}</li>`)
            .join("")}</ul>`,
      ),
      recent.length ? `<h2>Talked about now</h2>\n<ul>${recent.map(postLine).join("")}</ul>` : "",
    ].join("\n"),
  };
}

async function talkbackCommunity(env: AppEnv, origin: string, id: string): Promise<Page> {
  const c = COMMUNITY_BY_ID[id];
  const path = `/talkback/c/${encodeURIComponent(id)}`;
  if (!c) return notFound(path);
  const list = env.DB ? await talkback.posts(env, { community: id, sort: "hot" }) : [];
  return {
    status: 200,
    title: `${c.name} — Talkback, at ${SITE}`,
    description: c.about,
    path,
    jsonld: [
      { "@type": "CollectionPage", name: c.name, description: c.about, url: origin + path },
      crumbs(origin, [[SITE, "/"], ["Talkback", "/talkback"], [c.name, path]]),
    ],
    body: [`<h1>${esc(c.name)}</h1>`, `<p>${esc(c.about)}</p>`, list.length ? `<ul>${list.map(postLine).join("")}</ul>` : "<p>Nothing posted here yet.</p>"].join("\n"),
  };
}

async function talkbackPost(env: AppEnv, origin: string, id: string): Promise<Page> {
  const path = `/talkback/${encodeURIComponent(id)}`;
  if (!env.DB) return notFound(path);
  return orMissing(path, async () => {
    const { post, comments } = await talkback.thread(env, id, null);
    if (post.status === "removed") return notFound(path, 410);
    const c = COMMUNITY_BY_ID[post.community];
    const live = comments.filter((x) => x.status === "live");
    const description = plain(post.body) || post.title;
    return {
      status: 200,
      title: `${post.title} — ${c?.name ?? "Talkback"}, at ${SITE}`,
      description,
      path,
      type: "article",
      jsonld: [
        {
          "@type": "DiscussionForumPosting",
          headline: post.title,
          text: plain(post.body, 2000),
          url: origin + path,
          datePublished: iso(post.created),
          author: { "@type": "Person", name: post.author },
          interactionStatistic: [
            { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: Math.max(0, post.score) },
            { "@type": "InteractionCounter", interactionType: "https://schema.org/CommentAction", userInteractionCount: live.length },
          ],
          comment: live.slice(0, 50).map((x) => ({ "@type": "Comment", text: plain(x.body, 2000), datePublished: iso(x.created), author: { "@type": "Person", name: x.author } })),
        },
        crumbs(origin, [[SITE, "/"], ["Talkback", "/talkback"], ...(c ? ([[c.name, `/talkback/c/${c.id}`]] as [string, string][]) : []), [post.title, path]]),
      ],
      body: [
        `<article>`,
        `<h1>${esc(post.title)}</h1>`,
        `<p>${c ? `<a href="/talkback/c/${esc(c.id)}">${esc(c.name)}</a> · ` : ""}${esc(post.author)} · <time datetime="${iso(post.created)}">${iso(post.created).slice(0, 10)}</time>${post.item ? ` · about <a href="/outboard/${esc(post.item)}">an item in Outboard</a>` : ""}</p>`,
        talkMarkdown(post.body),
        `</article>`,
        live.length ? `<h2>${live.length} comment${live.length === 1 ? "" : "s"}</h2>\n<ul>${live.map((x) => `<li><b>${esc(x.author)}</b>${talkMarkdown(x.body)}</li>`).join("")}</ul>` : "",
      ].join("\n"),
    };
  });
}

/**
 * The imprint, the terms, the rules or the privacy notice, in the language
 * asked for: English is the text that applies, and a translation says so
 * first, with a link to it. A link to another of these pages keeps the
 * language.
 */
function legal(env: AppEnv, origin: string, id: LegalPage, lang: Lang): Page {
  const w = legalIn(lang);
  const imprint = people.imprint(env);
  const contact = imprint ? imprint.email : w.noContact;
  const keep = (h: string) => (lang === "en" ? h : h.replace(/href="(\/(?:imprint|terms|rules|privacy))"/g, (_m, p: string) => `href="${inLang(p, lang)}"`));
  const html = (t: string) => keep(legalHtml(t, contact));
  const words: Record<LegalPage, string> = {
    imprint: imprint
      ? `<dl><dt>${esc(w.labels.runBy)}</dt><dd>${esc(imprint.name)}</dd><dt>${esc(w.labels.address)}</dt><dd>${esc(imprint.address)}</dd><dt>${esc(w.labels.email)}</dt><dd><a href="mailto:${esc(imprint.email)}">${esc(imprint.email)}</a></dd><dt>${esc(w.labels.what)}</dt><dd>${esc(w.imprintWhat)}</dd></dl>`
      : `<p>${esc(w.imprintMissing)}</p>`,
    rules: `<ol>${w.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ol>\n<h2>${esc(w.grows)}</h2>\n<ul>${w.trust.map((t) => `<li><b>${esc(t.name)}.</b> ${esc(t.about)}</li>`).join("")}</ul>\n<p>${esc(w.screening)}</p>`,
    terms: `<p>${esc(w.termsIntro)}</p>\n<ol>${w.terms.map((c) => `<li><b>${esc(c.head)}</b> ${html(c.text)}</li>`).join("")}</ol>`,
    privacy: `<p>${esc(w.privacyIntro)}</p>\n<ul>${w.privacy.map((c) => `<li><b>${esc(c.head)}</b> ${html(c.text)}</li>`).join("")}</ul>\n<p>${html(w.privacyOutro)}</p>`,
  };
  // A translation points to the English text it was made from, which is the one that applies.
  const applies = lang === "en" ? "" : `<p class="applies" data-applies><i>${legalHtml(w.applies.replace("{page}", `/${id}`), contact)}</i></p>\n`;
  const path = inLang(`/${id}`, lang);
  return {
    status: 200,
    title: `${w.title[id]} — ${SITE}`,
    description: w.subtitle[id],
    path,
    lang,
    alternates: everyLanguage(`/${id}`),
    jsonld: [{ "@type": "WebPage", name: w.title[id], description: w.subtitle[id], url: `${origin}${path}`, inLanguage: lang }],
    body: `<h1>${esc(w.title[id])}</h1>\n<p>${esc(w.subtitle[id])}</p>\n${applies}${words[id]}`,
  };
}

/** Every feature, grouped as the page groups them, each with its status, its caveat and the editions that carry it. */
function features(origin: string, lang: Lang): Page {
  const named = (["hobbyist", "autopilot", "karaoke", "apprentice", "pro", "full"] as const).map((e) => EDITION_INFO[e]);
  const w = seoOf(lang);
  const word = w.word;
  const said = factsIn(lang);
  const groups = said.areas.map((a) => ({ a, facts: said.facts.filter((f) => areaOf(f) === a.id) })).filter((g) => g.facts.length);
  const path = inLang("/features", lang);
  return {
    status: 200,
    title: `${w.featuresTitle} — ${SITE}`,
    description: w.featuresDescription,
    path,
    lang,
    alternates: everyLanguage("/features"),
    jsonld: [{ "@type": "WebPage", name: w.featuresTitle, url: `${origin}${path}`, inLanguage: lang }, crumbs(origin, [[w.featuresTitle, path]])],
    body: [
      `<h1>${esc(w.featuresTitle)}</h1>`,
      `<p>${esc(said.status)}</p>`,
      ...groups.map(
        (g) =>
          `<h2 id="${g.a.id}">${esc(g.a.name)}</h2>\n<p>${esc(g.a.about)}</p>\n<ul>${g.facts
            .map((f) => {
              const eds = f.status === "planned" ? w.noEdition : named.filter((e) => carriedBy(f, e.modules)).map((e) => e.name).join(", ");
              return `<li><b>${esc(f.name)}</b> (${word[f.status]}; ${esc(eds)}). ${esc(f.about)}${f.caveat ? ` <i>${esc(f.caveat)}</i>` : ""}</li>`;
            })
            .join("")}</ul>`,
      ),
    ].join("\n"),
  };
}

// --- Pricing and the comparisons ------------------------------------------------------

/** The languages the page itself carries its prices and comparisons in; the others read English here. */
const carriedIn = (lang: Lang): BuiltInLang => ((BUILT_IN as readonly string[]).includes(lang) ? (lang as BuiltInLang) : "en");
/** The same page in each language it carries, and the one offered to anyone else. */
const carriedLanguages = (path: string) => [...BUILT_IN.map((l) => ({ lang: l as string, path: inLang(path, l) })), { lang: "x-default", path }];
/** A heading's words without its markup: "One download.<br />Seven editions." as one line. */
const unmarked = (html: string) => html.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/** The editions and their prices, at the list price in US dollars (the page shows the visitor's own). */
function pricing(origin: string, asked: Lang): Page {
  const lang = carriedIn(asked);
  const p = PRICING[lang];
  const path = inLang("/pricing", lang);
  const heading = unmarked(p.title);
  // The lead names the trial's length as a blank, as the page fills it.
  const lead = fill(p.lead, { days: TRIAL_DAYS });
  const usd = (cents: number) => dollars(cents / 100);
  const line = (e: (typeof NAMED)[number]) => {
    const info = EDITION_INFO[e];
    const words = p.editions[e];
    const once = listPrice(e, "perpetual");
    const cost = once === 0 ? p.free : [`${usd(once)} ${p.per.perpetual}`, `${usd(listPrice(e, "lifetime"))} ${p.per.lifetime}`, `${usd(listPrice(e, "monthly"))} ${p.per.monthly}`, `${usd(listPrice(e, "yearly"))} ${p.per.yearly}`].join(" · ");
    return `<li><b>${esc(info.name)}</b>: ${esc(cost)}. ${esc(words.tagline)} <i>${esc(words.forWho)}</i></li>`;
  };
  return {
    status: 200,
    title: `${p.eyebrow}: ${heading} — ${SITE}`,
    description: plain(lead),
    path,
    lang,
    alternates: carriedLanguages("/pricing"),
    jsonld: [
      {
        "@type": "SoftwareApplication",
        name: SITE,
        applicationCategory: "MultimediaApplication",
        operatingSystem: "Windows, macOS, Linux",
        url: `${origin}/`,
        image: origin + SHARE_IMAGE,
        offers: NAMED.map((e) => ({ "@type": "Offer", name: `${EDITION_INFO[e].name} edition`, description: p.editions[e].tagline, price: (listPrice(e, "perpetual") / 100).toFixed(2), priceCurrency: "USD", url: origin + path })),
      },
      crumbs(origin, [[p.eyebrow, path]]),
    ],
    body: [`<h1>${esc(heading)}</h1>`, `<p>${esc(lead)}</p>`, `<p>${esc(p.lifetimeAbout)}</p>`, `<ul>${NAMED.map(line).join("")}</ul>`, `<p><a href="/#download">${esc(p.downloadFree)}</a></p>`].join("\n"),
  };
}

/** What owning it all costs, as the table says it. */
function priceOf(c: Col, lang: BuiltInLang): string {
  const p = PRICING[lang];
  const x = PRICES[c];
  if (x.free) return p.free;
  return [
    x.once && `${dollars(x.once)} ${p.per.perpetual}`,
    x.lifetime && `${dollars(x.lifetime)} ${p.per.lifetime}`,
    x.monthly && `${dollars(x.monthly)} ${p.per.monthly}`,
    x.yearly && `${dollars(x.yearly)} ${p.per.yearly}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** djmanzo beside the others (`/compare`), or beside one of them (`/compare/virtualdj`): the same table the page shows, in words. */
function compare(origin: string, asked: Lang, slug?: string): Page {
  const lang = carriedIn(asked);
  const w = COMPARE[lang];
  const focus = isRivalSlug(slug) ? RIVAL_PAGES[slug] : null;
  const base = focus ? `/compare/${slug}` : "/compare";
  const path = inLang(base, lang);
  const cols: readonly Col[] = focus ? ["djmanzo", focus] : COLS;
  const mark = (v: boolean | "beta" | "notYet") => (v === true ? "✓" : v === false ? "—" : w[v]);
  const cell = (r: (typeof ROWS)[number], c: Col) => (r === "price" ? priceOf(c, lang) : mark(MARKS[r][COLS.indexOf(c)]));
  const table = [
    `<table>`,
    `<thead><tr><th></th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>`,
    `<tbody>${ROWS.map((r) => `<tr><th scope="row">${esc(w.rows[r])}</th>${cols.map((c) => `<td>${esc(cell(r, c))}</td>`).join("")}</tr>`).join("")}</tbody>`,
    `</table>`,
  ].join("");
  const corners = (focus ? RIVALS.filter((r) => r === focus) : RIVALS).map(
    (r) => `<h2>${esc(fill(w.vs, { name: r }))}</h2>\n<p><b>${esc(fill(w.stronger, { name: r }))}</b> ${esc(w.rivals[r][0])}</p>\n<p><b>${esc(w.different)}</b> ${esc(w.rivals[r][1])}</p>`,
  );
  const named = focus ? fill(w.vs, { name: focus }) : fill(w.vs, { name: RIVALS.join(", ") });
  // A search for a VirtualDJ alternative is made in English; the other languages keep their own words.
  const title = focus && lang === "en" ? `${named}: a ${focus} alternative for Windows, macOS and Linux` : named;
  const keep = (html: string) => html.replace(/href="(\/[a-z]+)"/g, (_m, p: string) => `href="${inLang(p, lang)}"`);
  return {
    status: 200,
    title: `${title} — ${SITE}`,
    description: plain(focus ? w.rivals[focus][1] : w.lead),
    path,
    lang,
    alternates: carriedLanguages(base),
    jsonld: [{ "@type": "WebPage", name: named, url: origin + path, inLanguage: lang }, crumbs(origin, focus ? [[w.eyebrow, inLang("/compare", lang)], [named, path]] : [[w.eyebrow, path]])],
    body: [
      `<h1>${esc(named)}</h1>`,
      `<p>${esc(focus ? w.rivals[focus][1] : w.lead)}</p>`,
      table,
      `<p>${keep(fill(w.checked, { wishes: "/wishes" }))}</p>`,
      ...corners,
      focus ? "" : Object.keys(RIVAL_PAGES).map((s) => `<p><a href="${inLang(`/compare/${s}`, lang)}">${esc(fill(w.vs, { name: RIVAL_PAGES[s as keyof typeof RIVAL_PAGES] }))}</a></p>`).join(""),
      `<h2>${esc(w.notReady)}</h2>`,
      `<ul>${w.gaps.map((g) => `<li>${g}</li>`).join("")}</ul>`,
      `<p>${keep(fill(w.closing, { pricing: "/pricing" }))}</p>`,
      focus ? `<p><a href="${inLang("/compare", lang)}">${esc(w.all)}</a></p>` : "",
    ].join("\n"),
  };
}

/** What changed in djmanzo, version by version, in English; the page itself speaks the visitor's language. */
async function releasesPage(env: AppEnv, origin: string): Promise<Page> {
  const got = await releaseNotes.list(env);
  const list = "list" in got ? got.list : [];
  return {
    status: 200,
    title: `Release notes — ${SITE}`,
    description: "What changed in djmanzo, version by version: every feature a minor version, built for every system; every fix and step on the way a patch.",
    path: "/releases",
    jsonld: [{ "@type": "WebPage", name: "Release notes", url: `${origin}/releases` }, crumbs(origin, [["Release notes", "/releases"]])],
    body: [
      `<h1>Release notes</h1>`,
      `<p>Every change to djmanzo is a version. A new feature is a minor version, built for every system; a fix or a step on the way is a patch, which the next build carries.</p>`,
      ...(list.length
        ? list.slice(0, 60).map(
            (r) =>
              `<h2 id="v${esc(r.version)}">v${esc(r.version)} — ${esc(r.title.en ?? "")}</h2>\n<p><time datetime="${esc(r.date)}">${esc(r.date)}</time> · ${r.built ? "built for every system" : "a patch, in the next build"}</p>\n<ul>${(r.notes.en ?? []).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`,
          )
        : [`<p>The release notes could not be read just now.</p>`]),
    ].join("\n"),
  };
}

/** The feature requests, most wanted first, each with what became of it. */
async function wishesPage(env: AppEnv, origin: string): Promise<Page> {
  const list = await community.wishes(env);
  return {
    status: 200,
    title: `Feature requests — ${SITE}`,
    description: "Ask for what djmanzo should do next, vote for what others asked, and see what became of each.",
    path: "/wishes",
    jsonld: [{ "@type": "WebPage", name: "Feature requests", url: `${origin}/wishes` }, crumbs(origin, [["Feature requests", "/wishes"]])],
    body: `<h1>Feature requests</h1>\n<p>Ask for what djmanzo should do next, vote for what others asked, and see what became of each.</p>\n<ol>${list
      .map((w) => `<li><b>${esc(w.title)}</b> — ${esc(w.status)}, ${w.votes} vote${w.votes === 1 ? "" : "s"}${w.note ? `. ${esc(w.note)}` : ""}</li>`)
      .join("")}</ol>`,
  };
}

/** The account page: personal, so nothing in it is rendered and it is not indexed. */
function account(origin: string): Page {
  return {
    status: 200,
    title: `Your account — ${SITE}`,
    description: "Sign in, see your licences, and carry them into djmanzo.",
    path: "/account",
    noindex: true,
    jsonld: [{ "@type": "WebPage", name: "Your account", url: `${origin}/account` }],
    body: `<h1>Your account</h1>\n<p>Sign in with an account you already have; djmanzo keeps no password. Your licences follow you into djmanzo.</p>`,
  };
}

export const blogPath = (slug: string, lang: string) => `/blog/${encodeURIComponent(slug)}${lang === "en" ? "" : `?lang=${encodeURIComponent(lang)}`}`;

async function blogHome(env: AppEnv, origin: string, lang: string): Promise<Page> {
  const list = await blog.posts(env, { lang });
  return {
    status: 200,
    title: `The blog — ${SITE}`,
    description: "Articles about DJing, karaoke nights and djmanzo, each saying how it was written.",
    path: "/blog",
    jsonld: [{ "@type": "Blog", name: `The ${SITE} blog`, url: `${origin}/blog`, blogPost: list.slice(0, 50).map((p) => ({ "@type": "BlogPosting", headline: p.title, url: origin + blogPath(p.slug, p.lang) })) }],
    body: [`<h1>The blog</h1>`, list.length ? `<ul>${list.map((p) => `<li><a href="${esc(blogPath(p.slug, p.lang))}">${esc(p.title)}</a> — ${esc(p.excerpt)}</li>`).join("")}</ul>` : "<p>Nothing published yet.</p>"].join("\n"),
  };
}

async function blogPost(env: AppEnv, origin: string, slug: string, lang: string): Promise<Page> {
  return orMissing(blogPath(slug, lang), async () => {
    const p = await blog.post(env, slug, lang);
    const path = blogPath(p.slug, p.lang);
    const written = p.source.startsWith("ai:") ? `Drafted by an AI model${p.source.endsWith("+human") ? ", edited" : ""} and published by ${p.author}.` : `Written by ${p.author}.`;
    return {
      status: 200,
      title: `${p.title} — ${SITE}`,
      description: plain(p.excerpt || p.body),
      path,
      type: "article",
      lang: p.lang,
      alternates: p.languages.length > 1 ? [...p.languages.map((l) => ({ lang: l, path: blogPath(p.slug, l) })), { lang: "x-default", path: blogPath(p.slug, "en") }] : undefined,
      jsonld: [
        {
          "@type": "BlogPosting",
          headline: p.title,
          description: plain(p.excerpt || p.body),
          url: origin + path,
          inLanguage: p.lang,
          datePublished: iso(p.createdAt),
          dateModified: iso(p.updatedAt),
          author: { "@type": "Person", name: p.author },
          keywords: p.tags.length ? p.tags.join(", ") : undefined,
          image: p.cover && /^https:\/\//.test(p.cover) ? p.cover : origin + SHARE_IMAGE,
        },
        crumbs(origin, [[SITE, "/"], ["Blog", "/blog"], [p.title, path]]),
      ],
      body: [
        `<article>`,
        `<h1>${esc(p.title)}</h1>`,
        `<p class="byline"><time datetime="${iso(p.createdAt)}">${iso(p.createdAt).slice(0, 10)}</time> · ${esc(written)}</p>`,
        blogMarkdown(p.body),
        `</article>`,
        `<p><a href="/">The Signal Path</a> — what djmanzo is, followed from the groove to the floor.</p>`,
      ].join("\n"),
    };
  });
}

/** The handbook's chapters from the owner's Notion page, by category, in the order the page gives them. */
async function handbookHome(env: AppEnv, origin: string, lang: string): Promise<Page> {
  const chapters = notion.forVisitor((await notion.status(env)).entries, "handbook", lang);
  const groups = new Map<string, notion.Entry[]>();
  for (const c of chapters) groups.set(c.category ?? "djmanzo", [...(groups.get(c.category ?? "djmanzo") ?? []), c]);
  return {
    status: 200,
    title: `The handbook — ${SITE}`,
    description: "How djmanzo works, chapter by chapter: the decks, the mixer, the library, effects and stems, karaoke, the assistant and the teacher.",
    path: "/handbook",
    jsonld: [{ "@type": "WebPage", name: "The handbook", url: `${origin}/handbook` }, crumbs(origin, [["Handbook", "/handbook"]])],
    body: [
      `<h1>The handbook</h1>`,
      `<p>How djmanzo works, chapter by chapter.</p>`,
      ...(groups.size
        ? [...groups].map(
            ([category, list]) =>
              `<h2>${esc(category)}</h2>\n<ul class="chapters">${list.map((c) => `<li><a href="/handbook/${esc(c.slug)}${lang !== "en" ? `?lang=${esc(lang)}` : ""}">${esc(c.title)}</a>${c.summary ? ` — ${esc(c.summary)}` : ""}</li>`).join("")}</ul>`,
          )
        : [`<p>The handbook is being written. Until its first chapters are here, <a href="/features">the features</a> and <a href="/releases">the release notes</a> say what djmanzo does.</p>`]),
    ].join("\n"),
  };
}

/** One chapter of the handbook, its words and pictures as the owner wrote them in Notion. */
async function handbookChapter(env: AppEnv, origin: string, slug: string, lang: string): Promise<Page> {
  const chapters = notion.forVisitor((await notion.status(env)).entries, "handbook", lang);
  const c = chapters.find((e) => e.slug === slug);
  if (!c) return notFound(`/handbook/${slug}`);
  const path = `/handbook/${c.slug}`;
  const same = chapters.filter((e) => (e.category ?? "djmanzo") === (c.category ?? "djmanzo"));
  const at = same.indexOf(c);
  const step = (e: notion.Entry | undefined, word: string) => (e ? `<a href="/handbook/${esc(e.slug)}">${word}: ${esc(e.title)}</a>` : "");
  return {
    status: 200,
    title: `${c.title} — the ${SITE} handbook`,
    description: plain(c.summary || c.html.replace(/<[^>]+>/g, " ")),
    path,
    type: "article",
    lang: c.lang,
    jsonld: [
      { "@type": "TechArticle", headline: c.title, description: plain(c.summary || c.title), url: origin + path, inLanguage: c.lang, dateModified: c.edited || undefined, image: c.picture ? origin + c.picture.src : undefined },
      crumbs(origin, [[SITE, "/"], ["Handbook", "/handbook"], [c.title, path]]),
    ],
    body: [
      `<article class="handbook notion">`,
      `<p class="crumbs"><a href="/handbook">The handbook</a>${c.category ? ` · ${esc(c.category)}` : ""}</p>`,
      `<h1>${esc(c.title)}</h1>`,
      c.summary ? `<p class="lead">${esc(c.summary)}</p>` : "",
      c.picture ? `<figure><img src="${esc(c.picture.src)}" alt="" loading="lazy" decoding="async"></figure>` : "",
      c.html,
      `</article>`,
      `<nav class="steps">${[step(same[at - 1], "Before"), step(same[at + 1], "Next")].filter(Boolean).join(" · ")}</nav>`,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

/** The page at this path, or null when it is none of these. */
export async function pageFor(env: AppEnv, url: URL): Promise<Page | null> {
  const origin = url.origin;
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const [first, second, third] = parts;
  const asked = url.searchParams.get("lang");
  const lang: Lang = isLang(asked) ? asked : "en";
  if (!parts.length) return home(env, origin, lang);
  if (first === "outboard") {
    if (parts.length === 1) return outboard(env, origin);
    if (second === "maker" && third && parts.length === 3) return outboardMaker(env, origin, third);
    if (parts.length === 2) return outboardItem(env, origin, second);
    return notFound(url.pathname);
  }
  if (first === "talkback") {
    if (parts.length === 1) return talkbackHome(env, origin);
    if (second === "c" && third && parts.length === 3) return talkbackCommunity(env, origin, third);
    if (parts.length === 2) return talkbackPost(env, origin, second);
    return notFound(url.pathname);
  }
  if ((first === "imprint" || first === "terms" || first === "rules" || first === "privacy") && parts.length === 1) return legal(env, origin, first, lang);
  if (first === "features" && parts.length === 1) return features(origin, lang);
  if (first === "system-requirements" && parts.length === 1) return requirementsPage(origin, lang);
  if (first === "pricing" && parts.length === 1) return pricing(origin, lang);
  if (first === "compare" && parts.length === 1) return compare(origin, lang);
  if (first === "compare" && parts.length === 2) return isRivalSlug(second) ? compare(origin, lang, second) : notFound(url.pathname);
  if (first === "wishes" && parts.length === 1) return wishesPage(env, origin);
  if (first === "releases" && parts.length === 1) return releasesPage(env, origin);
  if (first === "account" && parts.length === 1) return account(origin);
  // Backstage is not a page for anyone here: whoever asks gets the 404 any missing page gets, the same
  // for everyone and never cached, and the browser shows Backstage only to a session the Worker lets in.
  if (first === "backstage") return notFound(url.pathname);
  if (first === "handbook") {
    const lang = url.searchParams.get("lang") || "en";
    if (parts.length === 1) return handbookHome(env, origin, lang);
    if (parts.length === 2) return handbookChapter(env, origin, second, lang);
    return notFound(url.pathname);
  }
  if (first === "blog") {
    const lang = url.searchParams.get("lang") || "en";
    if (parts.length === 1) return blogHome(env, origin, lang);
    if (parts.length === 2) return blogPost(env, origin, second, lang);
    return notFound(url.pathname);
  }
  return null;
}

/** The rendered page as a response, or null to leave the request to the static files. */
export async function serve(req: Request, env: AppEnv): Promise<Response | null> {
  const url = new URL(req.url);
  const page = await pageFor(env, url);
  if (!page) return null;
  const template = await (await env.ASSETS.fetch(new Request(`${url.origin}/`))).text();
  return new Response(render(template, page, url.origin), {
    status: page.status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      // Nothing personal is in it; a minute or two old is fine.
      "cache-control": page.status === 200 ? "public, max-age=120" : "no-store",
      ...(page.noindex ? { "x-robots-tag": "noindex" } : {}),
      ...SECURITY_HEADERS,
    },
  });
}

// --- For crawlers -----------------------------------------------------------------------

export function robots(origin: string): Response {
  const lines = ["User-agent: *", "Allow: /", "Disallow: /api/", "Disallow: /auth/", "Disallow: /login/", "Disallow: /callback/", "", `Sitemap: ${origin}/sitemap.xml`, ""];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Everything anyone may read, with when it last changed where that is known. */
export async function sitemap(env: AppEnv, origin: string): Promise<Response> {
  type Entry = { path: string; lastmod?: number; alternates?: { lang: string; path: string }[] };
  const entries: Entry[] = ["/outboard", "/talkback", "/blog", "/wishes", "/releases", "/handbook"].map((path) => ({ path }));
  // The handbook's chapters, from the owner's Notion page (worker/notion.ts).
  const chapters = notion.forVisitor((await notion.status(env)).entries, "handbook", "en");
  entries.push(...chapters.map((c) => ({ path: `/handbook/${c.slug}`, lastmod: Date.parse(c.edited) || undefined })));
  // A list page changed when the newest thing on it did: its <lastmod> is that, set below where known.
  const hub = (path: string, times: (number | undefined)[]) => {
    const newest = Math.max(0, ...times.filter((t): t is number => typeof t === "number" && t > 0));
    const e = entries.find((x) => x.path === path);
    if (e && newest > 0) e.lastmod = newest;
  };
  // The pages a search engine is given in every language, each with the others beside it.
  for (const path of ["/", "/features", "/system-requirements", "/imprint", "/terms", "/rules", "/privacy"]) entries.unshift(...SEO_LANGS.map((l) => ({ path: inLang(path, l), alternates: everyLanguage(path) })));
  // Prices and the comparisons, in the languages the page carries them in.
  for (const path of ["/pricing", "/compare", ...Object.keys(RIVAL_PAGES).map((s) => `/compare/${s}`)]) entries.push(...BUILT_IN.map((l) => ({ path: inLang(path, l), alternates: carriedLanguages(path) })));
  entries.push(...COMMUNITIES.map((c) => ({ path: `/talkback/c/${c.id}` })));
  if (env.DB) {
    const items = await market.listing(env);
    entries.push(...items.map((c) => ({ path: `/outboard/${c.id}`, lastmod: c.updated })));
    entries.push(...[...new Set(items.map((c) => c.owner))].map((uid) => ({ path: `/outboard/maker/${encodeURIComponent(uid)}` })));
    const { results } = await env.DB.prepare("SELECT id, created FROM posts WHERE status = 'live' ORDER BY created DESC LIMIT 1000").all<{ id: string; created: number }>();
    entries.push(...results.map((p) => ({ path: `/talkback/${p.id}`, lastmod: p.created })));
    hub("/outboard", items.map((c) => c.updated));
    hub("/talkback", results.map((p) => p.created));
  }
  const published = await blog.posts(env, {});
  hub("/blog", published.map((p) => p.updatedAt));
  // The release notes as last read from GitHub (cached in KV); never fetched just for the sitemap.
  const notes = await env.KV.get<{ list: { date: string }[] }>("cache:release-notes", "json").catch(() => null);
  hub("/releases", (notes?.list ?? []).map((n) => Date.parse(`${n.date}T00:00:00Z`)).filter((t) => !Number.isNaN(t)));
  const bySlug = new Map<string, typeof published>();
  for (const p of published) bySlug.set(p.slug, [...(bySlug.get(p.slug) ?? []), p]);
  for (const versions of bySlug.values()) {
    const alternates = versions.length > 1 ? versions.map((v) => ({ lang: v.lang, path: blogPath(v.slug, v.lang) })) : undefined;
    entries.push(...versions.map((v) => ({ path: blogPath(v.slug, v.lang), lastmod: v.updatedAt, alternates })));
  }
  const body = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">`,
    ...entries.map(
      (e) =>
        `<url><loc>${xml(origin + e.path)}</loc>${e.lastmod ? `<lastmod>${iso(e.lastmod)}</lastmod>` : ""}${(e.alternates ?? []).map((a) => `<xhtml:link rel="alternate" hreflang="${xml(a.lang)}" href="${xml(origin + a.path)}"/>`).join("")}</url>`,
    ),
    `</urlset>`,
  ].join("\n");
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
