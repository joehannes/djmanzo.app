import { describe, expect, it } from "vitest";
import { inline, linkFor, notionHtml, picturesIn } from "../shared/notionmd";

const keepAll = (url: string) => `/media/notion/${url.length}.webp`;
const dropAll = () => null;

/** Whether the HTML holds any tag other than the ones the reader makes, or an attribute it does not write. */
function onlyOurs(html: string): boolean {
  const allowed = ["p", "br", "strong", "em", "s", "code", "pre", "blockquote", "ul", "ol", "li", "a", "h2", "h3", "h4", "h5", "hr", "figure", "img", "figcaption", "aside", "span", "div", "details", "summary", "table", "thead", "tbody", "tr", "th", "td"];
  return [...html.matchAll(/<(\/?)([a-zA-Z0-9]+)([^>]*)>/g)].every(([, closing, name, attrs]) => {
    if (!allowed.includes(name)) return false;
    if (closing) return attrs.trim() === "";
    if (/\bon[a-z]+=|javascript:|data:/i.test(attrs)) return false;
    if (name === "a") return /^ href="(https:\/\/[^"<>]*|\/[^"<>]*)"( rel="noopener noreferrer" target="_blank")?$/.test(attrs);
    if (name === "img") return /^ src="\/media\/notion\/[^"]+" alt="[^"<>]*" loading="lazy" decoding="async"$/.test(attrs);
    return /^( class="[a-z0-9 -]+"| aria-hidden="true")*$/.test(attrs);
  });
}

describe("Notion's Markdown on the site", () => {
  it("makes headings one level under the page's own title", () => {
    expect(notionHtml("# Decks\n\n## Loading a record\n\n### Tip", dropAll)).toBe("<h2>Decks</h2>\n<h3>Loading a record</h3>\n<h4>Tip</h4>");
  });

  it("writes paragraphs, marks and lists", () => {
    expect(notionHtml("Press **Play** and *listen*.\nThen ~~wait~~ go.", dropAll)).toBe(
      "<p>Press <strong>Play</strong> and <em>listen</em>.<br>Then <s>wait</s> go.</p>",
    );
    expect(notionHtml("- one\n- two\n\t- under two\n- three", dropAll)).toBe("<ul><li>one</li><li>two<ul><li>under two</li></ul></li><li>three</li></ul>");
    expect(notionHtml("1. first\n2. second", dropAll)).toBe("<ol><li>first</li><li>second</li></ol>");
    expect(notionHtml("- [ ] to do\n- [x] done", dropAll)).toBe("<ul><li>☐ to do</li><li>☑ done</li></ul>");
  });

  it("keeps a picture through the site's copy, with its caption", () => {
    const url = "https://prod-files-secure.s3.us-west-2.amazonaws.com/w/f/mix.png?X-Amz-Signature=abc";
    expect(notionHtml(`![Two decks and the mixer](${url})`, () => "/media/notion/abc.webp")).toBe(
      '<figure><img src="/media/notion/abc.webp" alt="Two decks and the mixer" loading="lazy" decoding="async"><figcaption>Two decks and the mixer</figcaption></figure>',
    );
    // No copy: the picture is left out, its words kept.
    expect(notionHtml(`![The mixer](${url})`, dropAll)).toBe("<p>The mixer</p>");
    expect(picturesIn(`text\n\n![a](${url})\n\n<image source="https://example.test/b.png">b</image>`)).toEqual([url, "https://example.test/b.png"]);
  });

  it("reads Notion's own blocks: callouts, toggles, columns, tables, dividers", () => {
    expect(notionHtml('<callout icon="💡" color="gray_bg">\n\tKeep one hand on the fader.\n</callout>', dropAll)).toBe(
      '<aside class="callout"><span class="callout-icon" aria-hidden="true">💡</span><div><p>Keep one hand on the fader.</p></div></aside>',
    );
    expect(notionHtml("<details>\n<summary>Why two decks?</summary>\n\tOne plays, one waits.\n</details>", dropAll)).toBe(
      "<details><summary>Why two decks?</summary><p>One plays, one waits.</p></details>",
    );
    expect(notionHtml("<columns>\n\t<column>\n\t\tLeft\n\t</column>\n\t<column>\n\t\tRight\n\t</column>\n</columns>", dropAll)).toBe(
      '<div class="columns"><div class="column"><p>Left</p></div>\n<div class="column"><p>Right</p></div></div>',
    );
    expect(notionHtml("| Key | Does |\n| --- | --- |\n| Space | Play |", dropAll)).toBe(
      "<table><thead><tr><th>Key</th><th>Does</th></tr></thead><tbody><tr><td>Space</td><td>Play</td></tr></tbody></table>",
    );
    expect(notionHtml("Before\n\n---\n\nAfter", dropAll)).toBe("<p>Before</p>\n<hr>\n<p>After</p>");
  });

  it("drops what is private or empty: child pages, databases, unknown blocks", () => {
    expect(notionHtml('<page url="https://www.notion.so/abc">Secret plans</page>\n\nShown', dropAll)).toBe("<p>Shown</p>");
    expect(notionHtml('<unknown url="https://www.notion.so/x" alt="embed"/>\n\nShown', dropAll)).toBe("<p>Shown</p>");
    expect(notionHtml('<database url="https://www.notion.so/db">Tasks</database>', dropAll)).toBe("");
  });

  it("links out only over https, never into the private workspace, never a signed file", () => {
    expect(inline("[site](https://djmanzo.shop/pricing)")).toBe('<a href="https://djmanzo.shop/pricing" rel="noopener noreferrer" target="_blank">site</a>');
    expect(inline("[the handbook](/handbook/decks)")).toBe('<a href="/handbook/decks">the handbook</a>');
    expect(inline("[draft](https://www.notion.so/workspace/Draft-123)")).toBe("draft");
    expect(inline("[x](javascript:alert(1))")).toBe("x");
    expect(inline('<mention-page url="https://www.notion.so/p">Plans</mention-page> on <mention-date start="2026-12-24"/>')).toBe("Plans on 2026-12-24");
    expect(linkFor("//evil.test/x")).toBeNull();
    expect(notionHtml('<file source="https://prod-files-secure.s3.amazonaws.com/a.pdf?X-Amz-Signature=1">manual</file>', dropAll)).toBe("");
    expect(notionHtml('<bookmark url="https://example.test/guide">The guide</bookmark>', dropAll)).toBe(
      '<p><a href="https://example.test/guide" rel="noopener noreferrer" target="_blank">The guide</a></p>',
    );
  });

  it("lets no attack through, whatever is typed in Notion", () => {
    const attacks = [
      "<script>alert(1)</script>",
      '<img src=x onerror="alert(1)">',
      "[x](javascript:alert(1))",
      '[x](https://a.test/"onmouseover="alert(1))',
      "<iframe src=https://evil.test></iframe>",
      '<callout icon="&quot;><script>alert(1)</script>">hi</callout>',
      "![x](javascript:alert(1))",
      '<image source="javascript:alert(1)">x</image>',
      "<style>body{display:none}</style>",
      "<a href=https://evil.test>click</a>",
      "| <b>a</b> | <script>x</script> |\n| --- | --- |\n| <img src=x> | ok |",
      "<details><summary><script>alert(1)</script></summary>x</details>",
      "`<script>`",
      "```\n<script>alert(1)</script>\n```",
    ];
    for (const a of attacks) {
      const html = notionHtml(a, (u) => (/^https:\/\//.test(u) ? keepAll(u) : null));
      expect(onlyOurs(html), `${a} → ${html}`).toBe(true);
      expect(html).not.toMatch(/<script|onerror=|javascript:/i);
    }
  });
});
