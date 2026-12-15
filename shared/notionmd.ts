/**
 * The words the owner and the sessions write in Notion (the owner's word, 15
 * December: "use a notion page that gets read by the website"), as HTML the
 * site can put in with `{@html}`.
 *
 * Notion gives a page as Notion-flavoured Markdown (`GET /v1/pages/:id/
 * markdown`, version 2): ordinary Markdown with a few tags of its own for
 * what Markdown lacks — callouts, toggles, columns, coloured text, mentions.
 * This reads the part of it a website page uses and nothing more. Every
 * character is escaped first and only the tags below are made, so the same
 * holds here as in `markdown.ts`: no raw HTML passes, whatever is written in
 * Notion. Links are https or the site's own paths; a link into Notion itself
 * keeps its words and loses its address (the workspace is private).
 * Pictures go through `picture`, which turns Notion's hour-long file address
 * into the copy the site keeps (`worker/notion.ts`), or drops the picture.
 */

import { safeUrl } from "./markdown";

/** What a picture's address becomes on the site, or null to leave it out. */
export type PictureFor = (url: string) => string | null;

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const unescape = (s: string) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");

/** A page of Notion's own (a link into the private workspace), whatever its host is written as. */
const intoNotion = (url: string) => /^https:\/\/(?:[\w-]+\.)?notion\.(?:so|site|com)(?:\/|$)/i.test(url);

/** An address a link may carry: one of the site's own paths, or https that does not lead into Notion. */
export function linkFor(raw: string): string | null {
  const s = raw.trim();
  if (/^\/(?!\/)[\w\-./#?=&%]*$/.test(s)) return s;
  const url = safeUrl(s);
  return url && !intoNotion(url) ? url : null;
}

/** The attributes of one of Notion's tags: `source="…" color="…"`. */
function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z][\w-]*)="([^"]*)"/g)) out[m[1].toLowerCase()] = m[2];
  return out;
}

/** The inline marks of one block's text, which arrives unescaped. */
export function inline(raw: string): string {
  const kept: string[] = [];
  const keep = (html: string) => {
    kept.push(html);
    return `\u0000${kept.length - 1}\u0000`;
  };
  let s = raw.replace(/[\u0000\u0001]/g, "");
  // A mark written as itself: \* \_ \[ …
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!~|<>$=])/g, (_, c: string) => keep(escape(c)));
  // Code first, so nothing inside it is read as a mark.
  s = s.replace(/`([^`\n]+)`/g, (_, c: string) => keep(`<code>${escape(c)}</code>`));
  // Notion's inline tags: a date keeps its date, a line break its break, every other tag only its words.
  s = s.replace(/<mention-date\b[^>]*>/gi, (tag) => {
    const a = attrs(tag);
    return a.start ? a.start + (a.end ? ` – ${a.end}` : "") : "";
  });
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<\/?[a-zA-Z][\w-]*(?:\s[^<>]*)?\/?>/g, "");
  s = escape(s);
  // [words](address): the address read back from its escaped form and checked. One level of
  // brackets inside the address is its own (an encyclopedia's `…/Bass_(sound)`).
  s = s.replace(/\[([^\]\n]{1,300})\]\(((?:[^\s()]|\([^\s()]*\)){1,800})\)/g, (_, label: string, href: string) => {
    const url = linkFor(unescape(href));
    if (!url) return label;
    const outside = /^https:/.test(url);
    return keep(`<a href="${escape(url)}"${outside ? ' rel="noopener noreferrer" target="_blank"' : ""}>${label}</a>`);
  });
  s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/(^|[^_\w])_([^_\n]+)_(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/~~([^~\n]+)~~/g, "<s>$1</s>");
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)]);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)]).replace(/\n/g, "<br>");
}

/** One level of a container's indentation taken off its lines. */
const outdent = (lines: string[]) => lines.map((l) => l.replace(/^(\t| {1,4})/, ""));

/** A block's colour or other attributes written after it (`{color="gray"}`), which the site does not show. */
const plain = (line: string) => line.replace(/\s*\{(?:[a-z-]+="[^"]*"\s*)+\}\s*$/i, "");

const OPEN = /^\s*<([a-zA-Z][\w-]*)\b([^>]*?)(\/?)>(.*)$/;

/** Where the tag opened at `start` closes, counting tags of the same name inside it. */
function closing(lines: string[], start: number, name: string): number {
  let depth = 0;
  const open = new RegExp(`<${name}\\b[^>]*?(?<!/)>`, "gi");
  const close = new RegExp(`</${name}\\s*>`, "gi");
  for (let i = start; i < lines.length; i++) {
    depth += (lines[i].match(open) ?? []).length;
    depth -= (lines[i].match(close) ?? []).length;
    if (depth <= 0) return i;
  }
  return lines.length - 1;
}

/** What is between a tag's opening and its close, the tag's own line's remainder first. */
function inside(lines: string[], start: number, end: number, name: string): { first: string; body: string[] } {
  const tail = (lines[start].match(OPEN)?.[4] ?? "").replace(new RegExp(`</${name}\\s*>\\s*$`, "i"), "");
  const body = end > start ? lines.slice(start + 1, end) : [];
  if (end > start) {
    const last = lines[end].replace(new RegExp(`</${name}\\s*>\\s*$`, "i"), "");
    if (last.trim()) body.push(last);
  }
  return { first: tail, body: outdent(body) };
}

/** A pipe table: its header row, then the rows after the line of dashes. */
function pipeTable(rows: string[]): string {
  const cells = (row: string) =>
    row
      .trim()
      .replace(/^\||\|$/g, "")
      .split(/(?<!\\)\|/)
      .map((c) => c.trim());
  const [head, , ...rest] = rows;
  const th = cells(head)
    .map((c) => `<th>${inline(c)}</th>`)
    .join("");
  const body = rest.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("");
  return `<table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>`;
}

/** Notion's styled table (`<table>` with `<tr>`, `<th>`, `<td>`), cells inline only. */
function tagTable(source: string): string {
  const rows = [...source.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) =>
    [...m[1].matchAll(/<(td|th)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((c) => ({ head: c[1].toLowerCase() === "th", text: c[2].trim() })),
  );
  if (!rows.length) return "";
  const row = (r: { head: boolean; text: string }[]) =>
    `<tr>${r.map((c) => (c.head ? `<th>${inline(c.text)}</th>` : `<td>${inline(c.text)}</td>`)).join("")}</tr>`;
  return `<table><tbody>${rows.map(row).join("")}</tbody></table>`;
}

/** A picture, its caption under it. */
function figure(url: string, caption: string, picture: PictureFor): string {
  const src = picture(url);
  if (!src) return caption.trim() ? `<p>${inline(caption)}</p>` : "";
  const alt = escape(caption.replace(/[*_`~[\]]/g, "").trim());
  const cap = caption.trim() ? `<figcaption>${inline(caption)}</figcaption>` : "";
  return `<figure><img src="${escape(src)}" alt="${alt}" loading="lazy" decoding="async">${cap}</figure>`;
}

/** Notion's address of a file signed for an hour: no use as a link once the hour is over. */
const signed = (url: string) => /[?&]X-Amz-(?:Signature|Credential)=/i.test(url);

/** The blocks of a page, or of a container inside one. */
function blocks(lines: string[], picture: PictureFor): string {
  const out: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join("\n"))}</p>`);
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = plain(lines[i]);
    if (/^\s*$/.test(line)) {
      flush();
      continue;
    }
    if (/^\s*```/.test(line)) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
      out.push(`<pre><code>${escape(code.join("\n"))}</code></pre>`);
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flush();
      // The page's own title is the site's h1; Notion's # is the first level under it.
      const level = heading[1].length + 1;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (/^\s*(?:---+|\*\*\*+)\s*$/.test(line)) {
      flush();
      out.push("<hr>");
      continue;
    }
    const image = line.match(/^\s*!\[([^\]]*)\]\(([^\s)]+)\)\s*$/);
    if (image) {
      flush();
      out.push(figure(image[2], image[1], picture));
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      flush();
      const quote: string[] = [];
      for (; i < lines.length && /^\s*>\s?/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ""));
      i--;
      out.push(`<blockquote>${blocks(quote, picture)}</blockquote>`);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      flush();
      const rows: string[] = [];
      for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) rows.push(lines[i]);
      i--;
      out.push(pipeTable(rows));
      continue;
    }
    const list = line.match(/^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/);
    if (list) {
      flush();
      const ordered = /\d/.test(list[2]);
      const depth = list[1].length;
      const items: string[] = [];
      while (i < lines.length) {
        const m = plain(lines[i]).match(/^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/);
        if (!m || m[1].length !== depth || /\d/.test(m[2]) !== ordered) break;
        // What is indented under an item belongs to it.
        const under: string[] = [];
        let j = i + 1;
        for (; j < lines.length; j++) {
          const next = lines[j];
          if (/^\s*$/.test(next)) {
            const after = lines[j + 1];
            if (after !== undefined && (after.match(/^\s*/)?.[0].length ?? 0) > depth && !/^\s*$/.test(after)) continue;
            break;
          }
          if ((next.match(/^\s*/)?.[0].length ?? 0) <= depth) break;
          under.push(next.slice(depth));
        }
        let text = m[3];
        const todo = text.match(/^\[( |x|X)\]\s+(.*)$/);
        if (todo) text = `${todo[1] === " " ? "☐" : "☑"} ${todo[2]}`;
        items.push(`<li>${inline(text)}${under.length ? blocks(outdent(under), picture) : ""}</li>`);
        i = j;
        while (i < lines.length && /^\s*$/.test(lines[i])) {
          const after = lines[i + 1];
          const am = after !== undefined ? plain(after).match(/^(\s*)([-*+]|\d{1,3}[.)])\s+/) : null;
          if (am && am[1].length === depth) i++;
          else break;
        }
      }
      i--;
      out.push(ordered ? `<ol>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    const tag = line.match(OPEN);
    if (tag) {
      flush();
      const name = tag[1].toLowerCase();
      const selfClosing = tag[3] === "/";
      const end = selfClosing ? i : closing(lines, i, name);
      const a = attrs(tag[2]);
      const { first, body } = selfClosing ? { first: "", body: [] as string[] } : inside(lines, i, end, name);
      i = end;
      switch (name) {
        case "callout": {
          const icon = a.icon && !/^https?:/.test(a.icon) ? `<span class="callout-icon" aria-hidden="true">${escape(a.icon)}</span>` : "";
          out.push(`<aside class="callout">${icon}<div>${blocks([first, ...body], picture)}</div></aside>`);
          break;
        }
        case "details":
        case "toggle": {
          // The summary: a <summary> line, or the words after the opening tag.
          let summary = first;
          let rest = body;
          const s = [first, ...body].join("\n").match(/<summary>([\s\S]*?)<\/summary>/i);
          if (s) {
            summary = s[1];
            rest = [first, ...body].join("\n").replace(s[0], "").split("\n");
          }
          const level = /^h[1-4]$/i.test(a.heading ?? "") ? Number(a.heading.slice(1)) + 1 : 0;
          const title = level ? `<span class="h${level}">${inline(summary.trim())}</span>` : inline(summary.trim());
          out.push(`<details><summary>${title}</summary>${blocks(rest, picture)}</details>`);
          break;
        }
        case "columns":
          out.push(`<div class="columns">${blocks([first, ...body], picture)}</div>`);
          break;
        case "column":
          out.push(`<div class="column">${blocks([first, ...body], picture)}</div>`);
          break;
        case "table":
          out.push(tagTable([lines[i - (end - i)] ?? "", first, ...body].join("\n")));
          break;
        case "image": {
          const caption = [first, ...body].join(" ").trim();
          if (a.source) out.push(figure(a.source, caption, picture));
          break;
        }
        case "bookmark":
        case "embed":
        case "file":
        case "pdf":
        case "video":
        case "audio": {
          // A link that lasts: an address of the world's, never Notion's signed hour-long one.
          const href = linkFor(a.source ?? a.url ?? "");
          const words = [first, ...body].join(" ").trim() || href || "";
          if (href && !signed(href)) out.push(`<p><a href="${escape(href)}" rel="noopener noreferrer" target="_blank">${inline(words)}</a></p>`);
          break;
        }
        // Child pages, databases, meeting notes, what the API cannot show: private, or nothing to read.
        case "page":
        case "database":
        case "data-source":
        case "unknown":
        case "meeting-notes":
        case "transcription":
        case "empty-block":
        case "table_of_contents":
        case "table-of-contents":
          break;
        default:
          // A container the site does not know (a synced block, …): its words, without it.
          out.push(blocks([first, ...body], picture));
      }
      continue;
    }
    para.push(line);
  }
  flush();
  return out.join("\n");
}

/** A Notion page's Markdown as the site's HTML. */
export function notionHtml(source: string, picture: PictureFor): string {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  return blocks(lines, picture);
}

/** The addresses of every picture a page shows, so they can be copied before the page is made. */
export function picturesIn(source: string): string[] {
  const found = new Set<string>();
  for (const m of source.matchAll(/^\s*!\[[^\]]*\]\(([^\s)]+)\)\s*$/gm)) found.add(m[1]);
  for (const m of source.matchAll(/<image\b[^>]*\bsource="([^"]+)"/gi)) found.add(m[1]);
  return [...found];
}
