# The website: Isla Manzo

djmanzo's website presents the application, sells it, and is where a DJ's
account and licences live. It is one Cloudflare Worker with one KV namespace,
in this repository, and it is live at
**https://djmanzo.johannes-neugschwentner.workers.dev**.

> **The front door is the fourth version, the professional site, at
> `/`** (the owner's word, 20 October: "let it become the front page"). It
> is skinned for the visitor's region; see
> [The professional site](#the-professional-site-version-4-the-site-at-).
> Its pages have real paths (`/pricing`, `/outboard/…`, `/talkback/…`), and
> the Worker renders the marketplace's, the forum's, the blog's and the
> legal pages' words into it for search engines. Its preview address
> `/v4/` redirects to `/`, and an old `#/pricing` becomes `/pricing`.
>
> **The earlier versions are retired (25 October, the owner's word: "get rid
> of the deployments of the island, the needle, the shops versions").** The
> island (`/island/`), the Signal Path (`/signal/`) and the record shop
> (`/shop/`) are no longer built; the Worker sends their addresses here
> (`/shop/` to `/pricing`), and their old hash links still land: the
> island's `#/backstage`, `#/pase`, `#/muro`, `#/arena`, `#/gigs` and
> `#/plaza` become `/backstage`, `/account`, `/wishes`, `/compare`,
> `/nights` and `/people`, and a Signal Path stage (`#/amp`) the page and
> section that show the same. Everything they held that this site lacked
> came across first — see [One site](#one-site-25-october). The sections
> below that describe them are their history.
>
> The code lives in its own repository, **`joehannes/djmanzo_website`**
> (moved out of djmanzo's `website` branch on 21 October, history kept). The
> application is checked out inside it as a submodule at **`app/`**, pinned
> to a commit of djmanzo's `main`: the tests, `npm run shots`,
> `npm run facts:drift` and `npm run packs` read djmanzo from there and from
> nowhere else. Clone with `--recurse-submodules`, or run
> `git submodule update --init` after cloning.
>
## The idea

The site is an island, not a set of pages. It follows the application's own
metaphor ([VISUAL-LANGUAGE.md](../app/docs/VISUAL-LANGUAGE.md)): a watershed. Records wait
in the highlands (the record shop), two rivers meet at the booth the way two
decks meet at the mixer, and the river reaches the sea at the harbour (the box
office). Around the island float islets, one per genre, nearer for the music
the visitor names; past them the sea goes on in every direction, and every so
often a cay holds something worth knowing — a technique, a piece of the
culture, a karaoke host's trick.

Navigation uses a DJ's own controls: eight **hot-cue pads** jump to places
(the number keys too), a **crossfader** sets day or night (or follows the
visitor's clock or system), a **platter** is the minimap, and **Play the set**
is a guided tour in an order that depends on what the visitor said. Every
place opens as a record **sleeve** pulled from a crate. The **setlist** is a
plain list of every place, for anyone who would rather not drag a map, and
for screen readers.

**The MC** asks a few questions — name, DJ or karaoke host, genres, rooms,
gear, experience — and the island changes with each answer: the genre's
colours and display face, the loop the island plays, the islets that sail
closer, the order of the tour and the edition the box office opens on. The
genre knowledge (rooms, clothes, art, dances, how its DJs mix, the theme and
skin djmanzo ships for it) is in `src/lib/genres.ts`.

Everything audible is synthesised in the browser from each genre's pattern;
no recordings are used. Screenshots are of the real application.

## The places

| Place | What it is |
|---|---|
| El Muelle | What djmanzo is, honestly, with the real application on screen |
| La Cabina | A playable two-deck mixer: genre grooves, sync, EQ, crossfader, djmanzo's six effects |
| Tienda de Discos | The library's features as a crate to dig; a Camelot wheel |
| La Tarima | Karaoke: timed words, a guide voice, the voice and key knobs, a queue, emoji from the room |
| El Faro | three.js visuals that answer the music, three presets |
| La Taquilla | The shop |
| El Muro | The wishlist, with each wish's status |
| Radio Manzo | The blog, in many languages |
| La Arena | Comparisons with other DJ and karaoke software, including where they are stronger |
| El Tablero | Use cases: kinds of night, each walked through djmanzo's phases, with the edition it needs |
| La Plaza | Testimonials (moderated, none invented), comments, mixes, videos, sharing |
| Tu Pase | Sign-in, licences, the licence line to paste into djmanzo, passport stamps, the island's prize |
| Backstage | The crew's: overview, promo codes and vouchers, signed vouchers, wishes, moderation, orders, the blog desk, videos |

## Editions and prices

What an edition *is* comes from the application: `shared/editions.json`
is written from `dj_core::edition`, and a Rust test
(`crates/dj-core/tests/website_editions.rs`) fails when the two drift. What
it *costs* is [EDITIONS.md](../app/docs/EDITIONS.md)'s: half of what the professional
competitors charge on average, no edition dearer than the same modules
bought one by one, an upgrade the difference between two editions — and the
Hobbyist edition free, for ever, what every trial ends in.

| | Buy once | Monthly | Yearly |
|---|---|---|---|
| Auto-Pilot | $49 | $2.99 | $29.99 |
| Hobbyist | free, for ever | — | — |
| Apprentice | $69 | $4.49 | $44.99 |
| Karaoke | $55 | $3.49 | $34.99 |
| Pro DJ | $119 | $7.49 | $74.99 |
| Full | $149 | $9.49 | $94.99 |
| Custom | the modules chosen: $10, $15, $25, $39, $49 or $55 each | in proportion | |

Buying once is EDITIONS.md's price. **Monthly and yearly** are the owner's
own ask for the website (DIRECTIVE §134) and follow one rule that waits for
the owner's nod: Pro DJ's month is half the professional subscriptions'
average, every other edition's month in the same proportion to its one-time
price, a year ten months. The box office's board shows every reference with
its source, and tests hold the arithmetic (`test/catalog.test.ts`).
A Custom choice that reaches an edition's price is pointed at the edition.

**A free trial**: seven days of any edition, Full included, once per account
(`POST /api/trial`); a trial is a licence whose plan is `trial`.

**Regional prices** follow the World Bank's income groups: high income at
the list price, upper-middle at 60 %, lower-middle at 40 %, low at 30 %. The
group is *claimed* when the visitor picks a country and *proven* at payment:
the card's issuing country **and** the billing address must both be in it,
and where they disagree the higher price applies (`shared/regions.ts`,
`proven`). When the proof does not back the claim, the checkout says what
price it does back and asks before charging it. An IP address only decides
what the site shows first. **Students and teachers** pay half, recognised by
a verified school address (`.edu`, `.ac.xx`, or a domain in
`STUDENT_DOMAINS`) or marked by the crew in Backstage. The two discounts
**never stack**: the larger one applies.

## Paying

| Way | How the regional price is proven |
|---|---|
| Card (Stripe) | The Payment Element makes a payment method; the Worker reads its `card.country` and billing address, then charges or subscribes. 3-D Secure is handled. Renewals, cancellations and refunds arrive by webhook. |
| PayPal | The order is *authorised*, the payer's country read, and only then captured — or voided. Every plan is a prepaid term that does not renew. |
| Bank transfer | The order waits; the crew marks it paid in Backstage with the sending bank's country. |
| Demo | While no payment provider is configured: the same quote, proof and licence, with the countries typed in, and the licence marked demo. |

Promo codes are percent or fixed, general (any number of uses) or
individual (bound to one e-mail, single use); vouchers grant an edition and
plan outright. Backstage mints them one at a time, by the hundred, or one
per address in a list, and exports CSV. Walking the island (seven places)
earns a signed-in visitor an individual 15 % code.

## Accounts and licences

Sign-in is OAuth through Google, Apple, GitHub, Microsoft, Discord or
Facebook — whichever have keys set — with PKCE wherever the provider takes
it, and one callback address per provider, `/callback/<provider>`, for the
browser and the application alike. Apple's client secret is a short ES256
JWT the Worker signs, and Apple answers by posting a form back. Accounts
link by *verified* e-mail. With none configured the site offers a demo
sign-in, labelled; a demo account's purchases unlock nothing in djmanzo.

**djmanzo signs in here with its own protocol** (`worker/applicence.ts`),
the one `dj_app::licence` speaks and `services/licence` defines — the
owner's choice of one Worker for the shop and the licences (18 October):

1. djmanzo opens `/login/<provider>?state&code_challenge&port` in the DJ's
   browser, listening on that port of `127.0.0.1` (RFC 8252 with PKCE).
2. The DJ signs in with the provider; `/callback/<provider>` finds or makes
   their account here — the same one their purchases were made with — and
   sends the browser back to djmanzo's port with a two-minute, one-time
   grant.
3. djmanzo posts the grant and its verifier to `/licence` (and, if asked,
   starts the 7-day trial) and gets a signed licence line and a renewal
   token; `/renew` fetches a fresh line in the background; `/signout`
   forgets the token.

The line is `djmanzo-licence-1.<payload>.<Ed25519 signature>`: the account
(`github:583231`, never an e-mail address), the edition, Custom's modules, a
trial's end, when to renew — and, for a monthly or yearly plan,
`paid_until`, after which and a fortnight's grace djmanzo treats the plan as
lapsed at its next start. What was bought once carries no date. The tests
sign `services/licence`'s own test vectors byte for byte
(`test/applicence.test.ts`), and `dj_app::licence` reads the same
vectors, so the three cannot drift apart unnoticed. Without
`LICENCE_PRIVATE_KEY` the Worker signs with the development key, which only
a debug build of djmanzo believes.

**A release names this site** through djmanzo's `contracts/licence.json`
(copied here as `shared/licence.json`, and held to `wrangler.jsonc` by
`test/contracts.test.ts`): `service`, the site's address, and `key`, the
`standard` field of `/api/licence/public-key`, which the application carries
as `dj_app::licence::STORE_KEY`. Until djmanzo 0.90.0 the key was a
repository variable that was never set, and every release refused every
licence and voucher this site signed. `/api/licence/public-key` answers
`"djmanzo": true` while the two agree. A signed-in visitor can also copy
their licence line from the pass (`/api/me/licence-line`) and paste it into
Settings → Licence.

## Signed vouchers, `/redeem` and updates (§135)

**A signed voucher** is a gift of an edition, or a discount on it, in one
line the crew makes in Backstage → *Vouchers* and gives away
(`worker/voucher.ts`). The line is the application's
(`dj_app::voucher`): `djmanzo-voucher-1.<payload>.<Ed25519 signature>`,
signed with the licence key, so djmanzo tells a real one from a made-up one
with no network. The payload names the voucher (`MANZO-GIFT-7K3QXW`), the
edition (Custom with its modules), the percentage (100 is a gift: the
edition outright; less is a discount at the box office), when it was made,
optionally the last moment it may be taken (`until`), whom it is for
(`for`: accounts as a licence names them, `github:583231`, and e-mail
addresses; none for anybody) and a note. These are not the promo codes'
vouchers, which still work as before; Backstage keeps both.

- **Making them.** `POST /api/admin/vouchers` signs up to fifty at a time
  and keeps `voucher:<id>` for each: the line, who took it, whether it was
  withdrawn. `GET /api/admin/vouchers` lists them newest first with how
  often each was taken; `POST /api/admin/vouchers/<id>/revoke` withdraws one
  at the shop. A gift for anybody that djmanzo already wears offline stays
  worn: withdrawing reaches only the shop.
- **`/redeem?voucher=<line>`** is what djmanzo opens in the browser
  (`worker/redeem.ts`), a small page of the Worker's own. A line that is not
  a voucher, is withdrawn or past its last day is refused in a sentence. A
  **discount** says what it takes off and goes on to the box office
  (`/island/?voucher=…#/taquilla`), where the quote and every checkout take
  `voucher` (a line typed into the promo box counts too): its percentage is
  off the list price, in place of the regional, student and promo
  discounts — whichever is larger applies, never both. A **gift** asks the
  visitor to sign in, checks it is for them, and on *Take it* records the
  take and issues the edition, bought once, as a purchase is issued, so
  djmanzo's own sign-in fetches a licence that carries it. Once per person;
  a demo or crew sign-in cannot take one. After a sign-in the page returns
  as `/redeem?id=<id>`, since a line is too long to ride along.
- **A code by name.** Every voucher's id is a code a person can type: at
  `/redeem` (a box to type into; `/redeem?code=<code>` in any case) and in
  the box office's promo field, which reads a typed name as the voucher it
  names when no promo code has that name. The crew may choose the name
  (`SCHOOL-2027`) for a single code; a name already used by a voucher or a
  promo code is refused, not overwritten.
- **One code for a list** (`shared/giftlist.ts`). Backstage → *Vouchers*,
  *A list, one common code*: a pasted list or a CSV export of addresses and
  domains (`*@school.edu`, `*.uni.ac.at` for its subdomains too, a glob such
  as `dj.*@clubs.net`), each entry allowing a number of takes — the form's
  default, or a number on the entry's own line (`sam@band.org, 3`). An
  address is one person's allowance; a pattern is shared by everyone it
  admits; each person takes the code once. The list lives in the voucher's
  record, never in the line, which carries the domain patterns and a marker
  with an `@`: djmanzo therefore never wears such a code offline and sends
  whoever pastes it to `/redeem`, where they sign in. **Passed on**, when the
  crew allows it: someone not on the list names whoever gave them the code
  (a listed address, or a listed domain — a bare domain never names a
  listed address), and the take is charged to that entry, so the list's
  total is never exceeded. The gifter is named, not proven; the allowance is
  the bound. A gift is taken on the spot; for a discount the name is kept
  (`claims`) and the box office charges the payment to it. Takes record the
  entry (`via`) and the name given (`named`). Backstage shows, beside each
  code, what it does in sentences (`explain`), each entry's use, and who
  took it under whose name. Two people taking the last take at the same
  moment can both get it: KV is not a lock.
- **Letters to people** (`worker/outreach.ts`, Backstage → *Outreach*):
  a campaign is a letter, a list of contacts (pasted, or a CSV of name and
  address) and what each person is given. **The writer** drafts the
  letter and the answers to replies: any of the eleven in
  `worker/writers.ts` whose key is set (see *AI writers*, 12 December, at
  the end of this file): OpenRouter's free models (`OPENROUTER_API_KEY`, a
  free key from openrouter.ai/keys), Claude, Google Gemini, Groq, Cerebras,
  Mistral, OpenAI, DeepSeek, xAI, Together, or Workers AI within the site's
  free share. Up to four can be asked for the same letter or answer at
  once and their drafts set side by side. With
  OpenRouter the crew may pick a free model or leave it to the site,
  which ranks the free models it lists (`worker/openrouter.ts`, kept six
  hours) and tries the chosen one, then the next three, then OpenRouter's
  own free router, passing over a model that is busy (429) or failing;
  a wrong key stops at once and names the keys page. A free key allows
  50 requests a day (1,000 after buying 10 credits). **The gift**, made
  as each letter goes: *a code each* (a code held to that address, N
  takes, optionally passed on: a friend names the person who gave it,
  as with a list code), *a code per domain* (one code everyone written
  to at a domain shares, N takes in all; gmail.com, outlook.com and the
  other free-mail domains, `shared/freemail.ts`, get a code each
  instead), *signed lines each*, or none. The letter places it at
  `{vouchers}`, or at `{code}` and `{link}`; a letter that places none
  carries it at the end, with a sentence saying how it can be taken. A
  send that failed and is tried again reuses the gift it made. **Watching**:
  each campaign shows how many were written to, how many of its gifts
  were taken and passed on, its replies, and per person the code and its
  takes. **Replies** reach the Worker by Cloudflare Email Routing; the
  message is read out of its MIME parts (`worker/mailparse.ts`: nested
  multiparts, quoted-printable, base64, charsets, HTML only when there is
  no plain text) and shown as the person's own words, without the quoted
  letter under them. The crew may ask the writer for an answer, edit it
  and send it (Resend, "Re: …"); the answer is kept beside the reply.
- **Whose vouchers are believed.** The shop's own key, and any public key in
  `DJMANZO_GIFT_KEYS` (a variable: raw 32 bytes in base64, comma-separated),
  for a gift signed outside the site. It names the desktop side's gift key,
  so that side's `MANZO-GIFT-LT5VUK` is honoured here as djmanzo honours it;
  a voucher first seen under such a key gets its record then.

**Updates.** `GET /api/update/<target>/<arch>/<current>` answers djmanzo's
updater in Tauri's dynamic format (`worker/update.ts`); `/api/catalog`
gives the address as `updates`, in the updater's own template. It reads the
project's latest GitHub release (never a draft or a pre-release), kept in KV
for ten minutes (`cache:release`, and `cache:updater:<tag>` for its
manifest). Nothing newer: 204. Newer within the same major version, with the
release's `latest.json` naming this platform (`linux-x86_64`,
`darwin-aarch64`, …): 200 with `url` and `signature`, which djmanzo checks
against the key it was built with before installing. Newer but no manifest,
or none for this platform: 200 with the version, notes and release `page`
only, which djmanzo offers as a download. A new major version is always the
download only: buying once covers a major version, so it is never installed
by itself. The release of 19 October (0.47.0) carries no `latest.json` yet,
so today every djmanzo older than it is offered the download.

**Proven here:** `test/voucher.test.ts` and `test/update.test.ts` (40
tests): the desktop side's gift line read with its key, a signed line read
back, a changed byte and a wrong key refused, each rule of what a voucher
may say, whom it is for, Backstage behind the crew's door, `/redeem`
refusing and taking, the licence line djmanzo would then fetch, the
discount never stacking, and the updater's answers. Four mutants fail them:
the signature not checked, a new major offered for installing, a gift not
checked against whom it is for, a voucher's discount added to a promo's.
Backstage's form, the two `/redeem` pages and the box office carrying a
voucher were looked at under `wrangler dev`. **Not proven:** djmanzo itself
reading a line this site signed, and the update endpoint against GitHub
from `wrangler dev` (the container refuses the Worker's own request); its
answers are proven against a stand-in GitHub.

## Operating it

```
cd website
npm ci
npm test                      # the Worker's logic: prices, proof, promos, licences, flows
npx svelte-check
npm run build                 # read "✓ built"
npx wrangler deploy
```

`npx wrangler dev` serves it on `http://127.0.0.1:8787`; point a debug build
of djmanzo at it with `DJMANZO_LICENCE_SERVICE=http://127.0.0.1:8787` (without
`LICENCE_PRIVATE_KEY` it signs with the development key debug builds trust).
A running `wrangler dev` does not see a rebuilt `dist/`: restart it.
`node e2e/shoot.mjs URL out.png` takes a screenshot (set `DJMANZO_CHROMIUM`
where a browser is pre-installed). A Claude Code session opened on this
repository starts with workflows on (`.claude/settings.json`,
`enableWorkflows`); a person's own settings go in
`.claude/settings.local.json`, which git ignores.

**Every seventh new minor of djmanzo** (the owner's word, 15 December,
DIRECTIVE §143): move `app/` to the version whose screenshots djmanzo has
just retaken (its `contracts/website.json`), run `npm run shots`, and read
`npm run facts:drift`. Write each substantial feature since into
`shared/facts.ts` and its sixteen translations (`src/v4/i18n/facts/`;
`test/facts-i18n.test.ts` holds them), set `CHECKED_AGAINST` to the commit
read, and publish the same to Notion's Features (`npm run notion publish`).
A new screen in the screenshots needs its caption in every language
(`src/v4/i18n/screens.ts` and `packs/`; `test/screens-i18n.test.ts`).

**A deploy from a Claude Code cloud session fails at the files** (15
December): the session's proxy puts its own Cloudflare token on every request
to `api.cloudflare.com`, replacing the upload token wrangler is handed for
the static files, and Cloudflare answers 401 at `workers/assets/upload`.
Nothing is changed when it fails: the site stays as it was. Deploy from a
computer of the owner's, or from the repository's workflow once its
`CLOUDFLARE_API_TOKEN` is valid.

**A deploy replaces the Worker's plain variables with `wrangler.jsonc`'s**
unless `keep_vars` is set, as it now is: one deploy dropped the two the owner
had set in the dashboard. A variable that matters belongs in `wrangler.jsonc`;
a secret never does.

### The visitor's own country, inside their region's look (21 October)

The owner asked for the site to be styled per region "and origin of the
navigator ... more deeply and detailed and delightfully". Each region's
skin already wears a pattern, a divider, a symbol, a light and a typeface
from the visual culture around its music (`src/v4/looks.ts`). Under it,
44 countries now have a layer of their own (`shared/flavours.ts`): a
welcome in the country's words, the music its floors move to, and its
national colours, worn as a small flag beside the welcome, a two-pixel rule
under the bar and a faint light from the top of the page. A Dominican
visitor reads *¡Bienvenido! Dominican Republic · merengue, bachata and
dembow*; a Berliner *Willkommen!*; a Nigerian *Welcome · Ẹ káàbọ̀*. A country
not listed sees its region alone. The country is the one the region already
reads; nothing else about the visitor is.

### Supporters: Patreon, GitHub Sponsors, Ko-fi, Buy Me a Coffee (21 October)

The owner: "add the integration of patreon & co properly for each user".
Every person keeps up to six pages of their own on the official platforms
(as many as djmanzo signs into a pack, `dj_app::account::MOST`), shown on
their profile, their packs and beside their name in the forum; djmanzo
handles no money for anyone. A person is marked as **supporting djmanzo**
only when a platform says so (`worker/support.ts`), each named on their
account page:

| Platform | How the site knows | What the owner sets |
|---|---|---|
| Patreon | Connecting Patreon names the campaigns they are an active patron of | `PATREON_CLIENT_ID`, `PATREON_CLIENT_SECRET`, and the variable `PATREON_CAMPAIGN_ID` |
| GitHub Sponsors | Signing in or connecting with GitHub asks GitHub whom they sponsor (and whether they have a Sponsors page of their own, then shown as verified) | the variable `GITHUB_SPONSORS_LOGIN`, djmanzo's account there |
| Ko-fi | Ko-fi's webhook to `/api/webhooks/kofi`, with the token Ko-fi shows (Settings → API) | the secret `KOFI_VERIFICATION_TOKEN`, and that address in Ko-fi |
| Buy Me a Coffee | Its webhook to `/api/webhooks/buymeacoffee`, signed with the webhook's secret | the secret `BUYMEACOFFEE_WEBHOOK_SECRET`, and that address in its webhook settings |

A Ko-fi or Buy Me a Coffee payment is kept only as its payer's email
address against the platform, for a year (a membership for forty days, so
until the next month's payment, and at once no longer when a membership is
cancelled), and marks the account whose address a sign-in provider verified
as that one. `test/support.test.ts` covers each, and a wrong token, a
forged signature, someone else's address and a cancelled membership; four
mutants fail it.

### Secrets

Set with `npx wrangler secret put NAME`. None is committed.

| Secret | What it turns on |
|---|---|
| `ADMIN_TOKEN` | Backstage's key for when no account on its list is to hand: as a bearer, or given at `/api/auth/owner` to sign in as "Owner" (set) |
| `ADMIN_EMAILS` | Comma-separated addresses on Backstage's list, beside the owner and the list kept in Backstage (set) |
| `LICENCE_PRIVATE_KEY` | The Ed25519 signing key, PKCS#8 base64 (set). **Keep a copy**: a lost key means a new one, a new `PUBLIC_KEYS` entry in the application, and licences re-signed. It signs vouchers too. |
| `GOOGLE_CLIENT_ID` / `_SECRET` (and `GITHUB_`, `DISCORD_`, `FACEBOOK_`, `MICROSOFT_`) | That sign-in, in the browser and from djmanzo. Redirect URI: `https://<site>/callback/<provider>` |
| `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | Sign in with Apple: the Services ID, the team, and the key made for it (the `.p8`). Return URL: `https://<site>/callback/apple` |
| `STUDENT_DOMAINS` | Extra school e-mail domains, comma-separated, whose verified addresses get the student price |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | Card payments. Webhook: `https://<site>/api/webhooks/stripe` for `invoice.paid`, `customer.subscription.deleted`, `payment_intent.succeeded`, `charge.refunded` |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV` (`live` or `sandbox`) | PayPal |
| `DODO_API_KEY`, `DODO_PRODUCT_EUR`, `DODO_PRODUCT_USD`, `DODO_WEBHOOK_SECRET`, `DODO_ENV` | Dodo Payments, optional (`worker/dodo.ts`) |
| `BANK_TRANSFER_DETAILS` | The bank transfer option, with these details shown |
| `AI_PROVIDER` | Who speaks for the guide, screens new accounts' posts, drafts the blog and reads Insights; also settable in Backstage → Outreach → The site's AI. Unset: **Workers AI**, within the free share below (the owner pays for no AI, 19 October). Any writer's id from `worker/writers.ts` (`claude`, `openrouter`, `gemini`, `groq`, `cerebras`, `mistral`, `openai`, `deepseek`, `xai`, `together`): that provider, once its key is set, and Workers AI until then. `claude` needs credits on its key (a Claude subscription does not fund the API). `off`: the scripted guide, every new post held for the crew, drafts by hand. |
| `WORKERS_AI_MODEL` | The Workers AI model; unset, the default in `worker/model.ts`, a model on the Workers Free plan with JSON mode, asked not to think first (thinking spent the whole allowance before a word of the answer). |
| `AI_NEURONS_DAILY` | How much of Workers AI's free 10,000 neurons a day this site may spend (default 6,000; the account's other projects share the rest). Each reply is counted as Cloudflare reports it; past the share the guide falls back to its scripted questions, new posts wait for the crew and a draft is refused until the next UTC day. On the Workers Free plan use past 10,000 fails rather than costs; on Workers Paid it would be billed, which the share keeps this site from reaching on its own. Measured on 19 October: a guide turn costs about 72 neurons, so about 80 turns a day. |
| `ANTHROPIC_API_KEY` | Claude: for the site with `AI_PROVIDER=claude`, and as a writer of letters. A Worker secret, or set in Backstage → Outreach → AI writers, kept sealed like the payment keys. |
| `OPENROUTER_API_KEY` | OpenRouter: a free key from openrouter.ai/keys, set in Backstage → Outreach, kept sealed like the payment keys. Free models need a key too. |
| `OPENROUTER_MODEL` | The free model OpenRouter is asked first; unset, the most suitable free model OpenRouter lists. |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `MISTRAL_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `XAI_API_KEY`, `TOGETHER_API_KEY` | That provider as a writer, and as the site's AI when `AI_PROVIDER` names it. A Worker secret, or set in Backstage → Outreach → AI writers (sealed). Each is checked against the shapes that provider issues before it is kept. |
| `CLAUDE_MODEL`, `GEMINI_MODEL`, `GROQ_MODEL`, … (one per writer) | The model that writer uses. Unset: the first of a few preferences in `worker/writers.ts` that the provider's own model list still has, else the first chat model it lists. Picked from that list in Backstage, or typed. |
| `ANTHROPIC_WORKSPACE_ID` | Only for a key made outside any workspace: the workspace (`wrkspc_…`, Console → Settings → Workspaces) each request spends from, sent as `anthropic-workspace-id`. Without it such a key is refused and the guide falls back to its scripted questions. A key made inside a workspace needs none. |
| `GUIDE_MODEL`, `BLOG_MODEL`, `MOD_MODEL` | With Claude: which model each speaks through. Unset, the Worker asks the Models API for the newest model the key can use and remembers it for a day (`worker/model.ts`); a smaller model for the guide costs less per visitor. No model is named in the repository. |
| `GUIDE_DAILY` | Guide turns a day, all visitors together (default 400). Each visitor has 30 an hour. |

`DEMO_MODE` (a var) is `auto`: demo while no payment provider is set. With
the first real provider set, the demo checkout and demo sign-in switch off
by themselves.

### The guide, and what the site may know about a visitor

The Signal Path (`/`) asks before it senses anything, one sense at a
time, with a yes and a no of the same weight, and remembers the answer in
the visitor's browser (`djmanzo.consent`); *Your night*, in the corner of
every screen, shows what is known and has *Forget me*, which removes every
`djmanzo.*` entry the browser holds.

| Endpoint | Asked when | What it does |
|---|---|---|
| `GET /api/where` | The visitor allowed *roughly where you are* | City, region, country, time zone and a point rounded to 0.1° from Cloudflare's edge (`request.cf`). Nothing stored. Under `wrangler dev` the edge is simulated (a stand-in town). |
| `GET /api/weather?lat&lon` | A point is known (the town's, or the browser's own location if the visitor allowed that, rounded to 0.01° in the browser) | MET Norway's forecast for the hour, summed up in a word (`clear` … `thunder`). The point is rounded again on arrival and never stored; the answer is kept in Cloudflare's cache for as long as MET says it holds, so no KV write is spent on it. 30 an hour per address. |
| `GET /api/guide` | The page opens the guide | Whether the guide speaks (a key is set). |
| `POST /api/guide` | The visitor answers the guide | One turn: Claude's reply as `{ say, options, actions }`. |

**The guide** (`worker/guide.ts`) is told what djmanzo does only from
`shared/facts.ts`, the catalogue and the stage script, with the house rules
(planned is never shipped; beta, not yet through a real gig; no personal
questions; a scene's roots are history, never a guess about a visitor). Its
system prompt is the same for every visitor and cached. It *proposes*
actions — `set_style`, `set_role`, `go_to`, `show`, `recommend`,
`start_trial`, `open_checkout`, `ask` — and the Worker drops any that names
no real style, stage, screen, edition, role or permission. The page carries
out only the harmless ones by itself (re-dressing the path, noting what the
visitor does, showing a screenshot); going somewhere, asking for a location
and the box office are buttons the visitor presses. The opening line is the
page's own, so a visitor who leaves at once costs nothing. Without a key,
past a cap (30 turns an hour per visitor, `GUIDE_DAILY` a day for everyone),
past forty turns, or on any failure, the page falls back to the scripted
questions and says why. Each paid turn costs two KV writes (the two caps) —
on the free plan's thousand a day, `GUIDE_DAILY` keeps that in bounds.
Nothing a visitor types is stored by the site.

`/?sky=rain` (or `clear`, `partly`, `cloudy`, `fog`, `snow`,
`thunder`) shows that sky without asking anyone where they are — for
previews and the browser tests.

### Pictures and videos of the application

The site shows djmanzo only as it is: screenshots from
[`screenshots/`](../app/docs/screenshots/) and the owner's own videos (§139).

- **Screenshots.** `npm run shots` (`scripts/shots.mjs`) reads the
  folder and its README, encodes every picture as WebP in the Chromium the
  browser tests use, and writes `public/shots/app/` and `shared/shots.json`
  (screen, theme, skin and the README's caption for each), plus
  `public/shots/share.jpg` from the showcase's hero for the page's share
  tags. It stops at a picture the README does not describe or a skin djmanzo
  does not have. Run it after the folder changes and commit what it writes;
  `test/shots.test.ts` fails while the two disagree. It also writes
  `shared/shots-from.json`: the screenshots' version, as djmanzo's
  `contracts/website.json` names it, and a hash of each source picture.
  `test/shots.test.ts` fails when app/ names newer screenshots than the
  pictures were made from, or when a source picture has changed since
  (DIRECTIVE §143: every seventh new minor the screenshots are taken anew;
  djmanzo's own tests fail at the seventh). A stage names the
  screens that show it (`src/stages/script.ts`); of those, the one pictured
  in the visitor's theme and skin is shown, else djmanzo's own look (Organic
  Base). The guide's `show` offers only screens that are pictured, each
  described. The island shows the same pictures; the older ones it had are gone.
- **Videos.** Backstage → *Videos*: a YouTube link, a title and, if it shows
  one, a stage of the Signal Path. That stage's reveal offers it beside the
  screenshot (*Watch it*); the player comes from `youtube-nocookie.com`, and
  only once the visitor presses it. Untagged videos stay in the island's
  plaza.
- **R2.** Enabled on the account on 19 October; the bucket `djmanzo-media`
  (binding `MEDIA`) holds Outboard's packs. Uploading the owner's videos and
  loops to it is still to be built; until then the videos are YouTube's, and
  the path plays no loops.

### Outboard and Talkback

The marketplace and the discussion space (§139, ADR-0012), on a D1 database
(`djmanzo`, `migrations/`; `npx wrangler d1 migrations apply djmanzo
--remote` after a new migration). Both are pages beside the stages, at
`/#/outboard` and `/#/talkback`, with the site's own pages (`/#/imprint`,
`/#/terms`, `/#/rules`, `/#/privacy`). The map offers them bottom left,
above the stage meter, where the path never runs. Such a page covers the
painting, so the painting stops drawing frames until the map is back (with
the software renderer the browser tests run on, this halved the full
Playwright run, 8.0 to 4.1 minutes).

- **Who may write.** Reading is open to all. Uploading, posting,
  commenting, voting, rating and reporting need an account a provider vouches
  for (not the demo sign-in) **and the imprint filled in**
  (`IMPRINT_NAME`, `IMPRINT_ADDRESS`, `IMPRINT_EMAIL` as variables; the
  owner's choice: closed until then).
- **Outboard** (`worker/market.ts`). A `.djpack` is checked by
  `worker/djpack.ts`, a port of djmanzo's own checker held to its verdicts
  word for word (`test/fixtures/packs/`, written by `dj_app::packs`'s tests;
  one rule is stricter: every tile handed out must only draw). It waits for
  the crew (Backstage → Outboard), who list it or say why not; the maker is
  told. A name stays with the key it was first uploaded under. Listed packs
  are published at `/api/outboard/packs.json` in djmanzo's index format.
  One rating an account, sorted by a mean drawn towards 3.5 while there are
  fewer than ten. A maker's page links only to official donation platforms
  (`shared/outboard.ts`); djmanzo handles no money. Packs are kept in R2
  (binding `MEDIA`, bucket `djmanzo-media`); without the binding the upload
  says so and the rest works.
- **Talkback** (`worker/talkback.ts`, `shared/talkback.ts`). Communities on
  the craft, the music, the gear, gigs and life, and djmanzo; posts in a
  small safe Markdown (`shared/markdown.ts`, everything typed is escaped),
  comments six deep, one vote an account, hot / new / top, full-text search.
  A new account (its first three days, or until a post of its has been
  read) posts three times a day without links; its posts are read first by
  a model's screen (Workers AI within the free share, or the provider
  `AI_PROVIDER` names; `MOD_DAILY`, default 200 a day) or, when it
  hesitates or is not to be had, held for the crew. Turnstile is checked once
  `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` are set. The crew can carry a
  proposal to the wishlist.
- **Moderation** (`worker/moderation.ts`). *Report* on everything; three
  reports hold a post or comment for the crew; the crew keeps or removes,
  and a removal always carries a statement of reasons the author is told
  (DSA Art. 16–17), who may reply as an appeal. Backstage → Talkback holds
  the queue.
- **Tests.** The Worker's SQL runs on Node's own SQLite (`test/d1.ts`); the
  browser tests use `wrangler dev --env test` (stand-in R2, an imprint and a
  crew token, placeholder ids that reach nothing real) with accounts seeded
  into its local storage (`e2e/seed.ts`).

### Found by search engines and link previews

The Signal Path is painted in the browser, so on its own a crawler or a chat
app's link preview would see one page with almost no words. `worker/seo.ts`
renders every page that has an address of its own into the same
`index.html`, between its `<!--seo-->` markers and in a `<main id="static">`:
its title, description, canonical address, Open Graph and Twitter tags,
structured data (JSON-LD), and its real words and links.

- **The addresses.** `/` (the map: every stage's reveal and the status
  line; `SoftwareApplication` with only the free Hobbyist edition as an
  offer, since nothing paid can be bought yet), `/outboard`, `/outboard/<id>`
  (`CreativeWork` with its rating), `/outboard/maker/<uid>` (`ProfilePage`),
  `/talkback`, `/talkback/c/<community>`, `/talkback/<id>`
  (`DiscussionForumPosting` with its comments), `/imprint`, `/terms`,
  `/rules`, `/privacy`, and `/blog`, `/blog/<slug>` (`BlogPosting`; another
  language is `?lang=de`, each named to the others with `hreflang`). All are
  in `run_worker_first`.
- **In the browser** a head script hides the rendered words and the app
  opens the same place (`src/v4/main.ts`; the Signal Path did the same over
  its painting until 20 October). Outboard,
  Talkback and the site's own pages now keep their paths in the address bar
  (an older `#/outboard` link is rewritten to `/outboard`); a link to one
  opens it without loading the page again, and the back button works. The
  stages keep their `#/groove` addresses. A blog post is not a place on the
  Signal Path, so it stays a page to read and the painting is not loaded.
- **Only what anyone may read.** The render is a visitor nobody knows: a
  pending item or a held post answers 404, a removed post 410, both with
  `noindex`. `/sitemap.xml` lists the pages above, every listed item and its
  maker, the newest thousand live posts, the communities and every published
  post in each of its languages; `/robots.txt` keeps crawlers out of `/api/`
  and the sign-in routes. The list pages (`/blog`, `/talkback`, `/outboard`,
  `/releases`) carry a `<lastmod>`: the time of the newest thing on them
  (the release notes only as cached, never fetched for the sitemap).
- **Told, not only crawled (IndexNow, 15 December).** `worker/indexnow.ts`
  tells Bing and the engines that share IndexNow (Yandex, Seznam, Naver, Yep)
  of a page the moment it goes live, changes or goes: a published, edited,
  unpublished or deleted blog post, a live Talkback post, one the crew keeps
  or removes, a comment, an Outboard item reviewed or removed. A draft or a
  held post is never named. The key is `INDEXNOW_KEY` in `wrangler.jsonc`,
  public by design, and its file is `public/<key>.txt`; without the variable
  (the tests, `--env test`) nothing is sent. After `npm run deploy` (and in
  the Deploy workflow), `scripts/indexnow.mjs` sends the pages the code
  builds, those in the sitemap without a `<lastmod>`; it never fails a
  deploy. Google takes no IndexNow and no sitemap ping: it rereads the
  sitemap on its own (the domain property in Search Console has it).
- **The words are the app's own.** The legal pages' text lives in
  `shared/legal.ts`, read by both the Worker and the Signal Path; the map's
  is `src/stages/script.ts`'s.
- **When the database fails** the page still opens, without its rendered
  words (the error is logged).
- **Tests.** `test/seo.test.ts` reads each page as a crawler would (status,
  head, parsed JSON-LD, words), including a post whose body tries to close
  the structured data's `<script>`; four mutants (unescaped JSON, a held
  post in the sitemap, a removed post served, the head added rather than
  replaced) were each caught. In the browser, `e2e/boards.spec.ts` opens an
  item and a post by their paths, follows links without a reload (caught
  when the links were let reload), and reads a blog post without the
  painting.

### What KV holds

The key layout is documented at the top of `worker/store.ts`. KV is
eventually consistent: listings can lag a write by up to a minute (a new
wish may take that long to appear on the wall), and a promo code's use count
can run one over its limit across two places in the same second. Both were
accepted rather than paid for with a Durable Object.

## The professional site (version 4, the site at `/`)

The owner asked for a site that looks like what it sells — professional,
stylish, fit for DJs, not comic — built on what the competitors' sites do
well, improved and augmented: an audiovisual, interactive experience with
beautiful photographs, GSAP motion, parallax and WebGL waveforms; a decent
shop, a marketplace and forums; an assistant and a user journey; and a look
adapted to where the visitor is, because European EDM does not look like a
Latin American merengue.

**What the competitors taught.** A research pass over VirtualDJ, Serato,
rekordbox, Traktor, djay, Mixxx and Engine DJ (20 October) ranked what to
take: Download and the price one click from everywhere; a monthly/yearly
toggle that shows the saving; a plans × features matrix, grouped; a free
tier labelled honestly; the real interface on screen; hardware searchable,
with honest support badges; release notes; marketplace cards with author,
rating and downloads; a topic FAQ; a feature-request board. And what to
beat: hidden or USD-only prices, carousels that hide content, a pricing page
that contradicts itself, Linux ignored (only Mixxx has it), and everyone's
brand blue.

**The skins.** Six looks, each a palette, its photographs, the grooves its
deck plays first, its waveform colours, and which of djmanzo's own themes
its screenshots are shown in (`src/v4/skins.ts`): *Club* (Europe: techno,
house, drum & bass), *Tropical* (Latin America and the Caribbean: merengue,
bachata, reggaeton, salsa, cumbia, dembow), *Urban* (North America),
*Afro* (Africa), *Neon* (East and Southeast Asia) and *Studio* (everywhere
else, amber — not blue). The country comes from the edge's reading, as the
prices already do; nothing else about the person is read. A country hears its
own music first within its skin (a Dominican visitor: merengue; a Londoner:
drum & bass). The visitor can change the look at any time (top right), and
the choice is kept in their browser; "Follow my location again" forgets it.
An address can force either, for previews and screenshots: `/?country=DO`,
`/?skin=neon`.

**The site at `/` (20 October).** It took over `index.html`, so the Worker's
renders for search engines (`worker/seo.ts`) now write into it:
- the home page's words are the facts that ship, nothing planned;
- `/outboard/…` and `/talkback/…` open the marketplace and forum in place;
- `/blog/…`, `/imprint`, `/terms`, `/rules` and `/privacy` are shown inside
  the site's frame (`pages/Read.svelte`).

Links between its own pages change the address without loading the page
again, and the back button works. The Signal Path moved to `/signal/`
(`signal/index.html`, `noindex`); the Worker's old `/signal` redirect is
gone, and `/v4/` redirects to `/` instead. The preview's pictures stay at
`/v4/art/`.

The board tests (`e2e/boards.spec.ts`) cover the marketplace and forum on
the new front page: upload, crew review, download of exactly what was
signed, rating, posts, votes, comments, reports, the blog and a phone. The
map's own tests run at `/signal/`. Three mutants were caught:
- no `/v4` redirect;
- old stage links not forwarded;
- the Worker's words not shown in the frame.

**The pages.**

- *Home*, in the order DJ software sites have taught people to read one:
  - the hero: the region's photograph drifting in parallax and leaning with
    the pointer, the promise, Download for the visitor's own system, and a
    deck;
  - proof (platforms, the free tier, openness, beta);
  - stems you can switch;
  - a tour of the real application in tabs, in the visitor's theme;
  - the assistant, karaoke, visuals and learning, each a photograph with the
    facts and their caveats;
  - a hardware search;
  - the marketplace's newest packs and the forum's busiest threads;
  - what is new (GitHub's releases);
  - a grouped FAQ;
  - the download, for each system with the truth about it.
- *Pricing*:
  - buy once / monthly / yearly, with the saving shown;
  - prices for the visitor's country and band, in their currency;
  - a "which one is yours?" finder;
  - the edition cards;
  - the plans × modules matrix;
  - the checkout, which reuses the shop's own (`src/shop/Checkout.svelte`,
    `SignIn.svelte`), with the live quote, promo codes, the trial and
    vouchers;
  - what the others charge, each price linked to its source.
- *Marketplace* and *Community*: Outboard and Talkback themselves, every
  function kept, in this look. Their own path links (`/outboard/…`,
  `/talkback/…`) stay on this page.
- *The assistant*, from every page:
  - it is the site's guide (`/api/guide`, Workers AI);
  - its proposals are buttons, and when it hears what the visitor plays the
    site changes its look;
  - with the AI off or spent, it says so and answers the common questions
    from a script.

**The waveforms.** The decks play patterns (the island's synthesiser), so
every hit is known before it sounds. The waveforms are computed from the
music's own events (`src/v4/wave/model.ts`), so they can show what is
coming ahead of the playhead, as djmanzo's own do. They are drawn by one
fragment shader (`wave/gl.ts`): three bands overlaid for the hero's deck,
four lanes for the stems. A 2D canvas draws them where WebGL 2 is missing.
They draw only while on screen, and hold still for a visitor who asked for
less motion.

**The pictures.** 26 photographs generated for the site with FLUX.2
[klein] 4B on Workers AI (1.4 MB as WebP), three per skin and eight
shared. None shows text, a logo or a real person. FLUX.2 [dev] and Leonardo's
Lucid Origin were priced and set aside: at 2,000–4,000 neurons an image they
would have spent the account's free day in four pictures; klein costs about
150. Pollinations' free FLUX was tried and was clearly worse.

**Every claim is a fact.** Feature text comes from `shared/facts.ts` with
its status and caveat (`FactList.svelte`); the hardware list is held to the
facts by a test; the Download notes match the releases (Apple silicon and
Intel, a karaoke build back to 10.13, Windows built but not yet run by a
person).

**Found while building it:** `regional()` turned a free edition's 0 into 49
cents in any discounted band (a readable .49 price made out of nothing). It
was latent: the Worker's quote refuses the Hobbyist edition outright ("free,
for ever"), and the island's box office never priced it, so no visitor saw or
paid it. The first page to ask `regional()` about the Hobbyist edition was
this one's own bar ("editions from $0.49" for the Dominican Republic). An
earlier commit message said the Worker would have quoted it; that was wrong.
`shared/regions.ts` now keeps free free, and a test covers every band.

**Found in production, and fixed:** asked "I play bachata at weddings,
which edition?", the live assistant (free Workers AI) switched the site to
the Tropical look, correctly, and then recommended "the Wedding edition",
which does not exist. The guide's reply cleaning (`worker/guide.ts`,
`withoutInventedEditions`) now drops any sentence that names an edition
djmanzo does not have, for every page that uses the guide. It is tested, and
the mutant is caught.

**Also fixed in the record shop**, found when its tests ran beside these
under load:
- *The needle can take far longer than meant to land.* The record's turn was
  a GSAP tween, and GSAP's lag smoothing stretches a tween when frames are
  slow. On a software renderer, or a weak device, that made the 1.3-second
  turn take much longer. Moves are now timed by the clock: choppier on a slow
  device, but on time, and they land even with nothing drawn.
- *A link to a room from inside the shop (`/shop/#cafe`) went nowhere.* It
  changed only the hash, and the shop did not listen for that; now it does.
  Without the fix the aisle test fails three runs in four under load: it
  catches it by timing, not every time.

**Proven here:**
- `test/v4.test.ts` (18): skins by country and by what the guide hears;
  contrast at WCAG AA on every skin; kicks where they fall and a stem that
  is off staying silent; addresses; screenshots by theme; hardware against
  the facts.
- `e2e/v4.spec.ts` (11 journeys): the look by country and by choice, kept
  and forgotten; waveforms that follow the look; the deck and its stems; the
  tour and the hardware search; the shop from the finder to a started trial;
  forum links kept on the page; the assistant's scripted answer leading to
  the shop; a phone with nothing sideways; nothing left hidden with less
  motion; older addresses landing; a page of words in the site's frame,
  with the site's own links followed in place.
- Four mutants fail them. Screenshots of every page in three skins and on a
  phone were looked at.

**Not proven:**
- that the music sounds right (no audio device here);
- frame rates on real GPUs and phones (only a software renderer was seen);
- the assistant speaking through the AI in this site (the test site has it
  off).

## Outboard and Talkback on the day they open (21 October)

The owner: "work on the marketplace and forum ... it should be usable at
once ... add default answers to default questions in the forums, default packs
to the marketplace ... mnemonic shortcut packs for different usages ... make
it so those cannot only substitute but complement existing mnemonics".

**Keyboard sets are a kind Outboard lists.** djmanzo's `main` installs
`keys` packs (§133, §137); the site now checks them as djmanzo does
(`worker/keyset.ts`): `keysets::check`'s rules word for word, from lists
djmanzo itself exports (`shared/keyrules.json`, written by
`tools/packsmith rules` from `app/`): the panels, boards, interface verbs,
guides, the action vocabulary, the first words of every mixer action djmanzo
writes, the deck verbs it uses that its vocabulary does not describe
(`sync_toggle`, its argument found by asking the parser), and djmanzo's whole
tree under Space. Where the site cannot run djmanzo's parsers it is stricter,
never looser: an action is held to its verb and the shape of its argument and
parsed whole again when djmanzo installs it; a `uiop` key and a keyboard map
are not taken here. One rule is the site's own: **a set in Outboard adds keys
and takes none of djmanzo's over** (djmanzo would let a set's key win on one
of its own letters). A pack's signed support links (§137: Patreon, Ko-fi, Buy
Me a Coffee, GitHub Sponsors, PayPal, Liberapay) are checked as djmanzo's
installer checks them and shown on its page. Kinds djmanzo installs that the
site cannot check yet (techniques, mappings, knowledge, lessons) are refused
by name rather than as unknown. Migration `0002` lets the table hold every
kind.

**Held to djmanzo by fixtures it writes.** `tools/packsmith fixtures`
makes 28 keys packs, one for each way of being refused, and records
djmanzo's own verdict on each (`test/fixtures/keys/`); `test/keyset.test.ts`
asks the site for the same verdict word for word, with one listed exception
(the takeover rule). Five mutants of the checker fail it.

**The crew's seven sets.** `packs/keys/` holds their sources;
`npm run packs` makes them with djmanzo's own `packs::make_keys`, checks each
again with `packs::check` and with the takeover rule, and writes them, signed
with the crew's key (`PACKSMITH_KEY`, a secret, never committed; public key
`P8Mn9E8HYxPALWdn+taLeHqDMsdZCGU48G22Qbrbs0M=`, fingerprint
`7884 d9c2 6ea7 f5c0`), to `public/packs/crew/` with an `index.json`. The
output is byte for byte the same each time it is made. Each set complements
rather than replaces, within djmanzo's rule that one set is worn at a time:
one that grows out of a set djmanzo ships carries all of that set's keys, and
each adds keys inside djmanzo's own groups where a letter is free:

| Set | On | Grows out of | Adds to djmanzo's groups |
|---|---|---|---|
| Karaoke host: the whole night | `k` | Karaoke host | `s g`, `s r`: the guide vocal under Stems |
| Noche latina | `n` | — | `d t`: tap the grid under Deck |
| Underground: long blends | `u` | — | `m l`, `m L`: the limiter under Mixer |
| Cuts and scratch | `c` | Scratch | — |
| Weddings and parties | `q` | — | — |
| Lights and screens | `i` | — | — |
| Practice drills | `l` | Learning | — |

**They list themselves** (`worker/seed.ts`): the first time Outboard is read
after a deploy whose `index.json` it has not seen, each pack is fetched from
the site's own static files, checked as an upload is, kept in R2 and listed
under the crew's account with no review. A pack already listed is left as it
is; one whose name a maker took first is left out and logged; a file that is
not the one the index names is left out. Wearing more than one set at once
would let a marketplace set sit beside one djmanzo ships instead of carrying
it: that is djmanzo's to do (`commands.rs` keeps one worn set).

**Talkback's first threads** (`shared/talkback-seed.ts`): 28 questions DJs
and karaoke hosts ask, each with the crew's answer, told as
`shared/facts.ts` tells djmanzo, caveats included, and the craft said plainly:
a welcome, which edition, installing on Linux, an old Mac, the Space keys,
importing a library, controllers, Spotify, installing a pack, the whole
karaoke night (guide vocal, lyrics, the guest's song and WhatsApp, music
between singers, phones), the long blend, sync or by ear, Camelot, bachata
into merengue, timecode, a beginners' thread, gain and the limiter, ears,
latency on Linux, lights, a wedding. They are written when Talkback is read
and their words have changed; a thread keeps its votes and replies.

**As the forums DJs use already work** (r/DJs, Discourse): a community's
pinned threads come first; the asker (or the crew) marks the reply that
answered it, which then comes first under the question and marks it
*Answered* in every list (`POST /api/talkback/posts/:id/answer`, migration
`0003`); and while a title is typed, threads that may already answer it are
offered. `test/seed.test.ts` covers the packs listed once, byte for byte
through djmanzo's index, a taken name and a changed file left out, the
threads answered and pinned first, found by search, kept through a rewrite,
and an answer marked only by whoever asked or the crew; six mutants fail it.

**Every pack on GitHub too.** djmanzo's `.github/workflows/release-packs.yml`
(on `main`) attaches every pack Outboard lists to each release, once a day to
the newest, and by hand to any tag, with `outboard-packs.json`, an index in
djmanzo's format naming them there; and it writes the same packs into
`community/packs.json`, the index djmanzo's Marketplace panel reads before a
DJ adds any, so the panel offers them with nothing set up. R2 stays the
site's store; GitHub's releases are the copy that outlives it.

## The record shop (version 3, previewed at `/shop/`)

The owner asked for something playful, interactive and meaningful — real
music, its theory, its places and people — with no wasted space, no
overlays and no extra steps. Five concepts were drawn up
(`v3-concepts/CONCEPTS.md`); the owner chose the mix recommended
there, with one change: the atlas became **a flat earth under a glass dome,
laid out as Gleason's 1892 map, that is also a record**.

**One shop, walked sideways.** Nine rooms side by side, each with one thing
to do. Scrolling is the browser's own, snapping to rooms (a swipe, a
trackpad, the arrow keys); nothing hijacks it. The navigation is a crate of
dividers along the bottom, the current one standing up; the address follows
the room (`/shop/#world`), so any room can be linked. A plain bar along the
top always leads to the ordinary pages: download, editions, the market, the
forum, the wishlist and sign-in. Don Ramón, who keeps the shop, says one line
per room and then lets the visitor be. *Hush* stops whatever plays.

| Room | What a visitor does there |
|---|---|
| Counter | Answers one question (DJ software, karaoke, just looking), remembered for the next visit; wakes the band on the counter one player at a time — drums, percussion, bass, chords and a sung tune — which is what stems are, in five grooves. |
| Crates | Pulls a sleeve from all seventeen genres: its back cover gives where it was born, its tempo, how it is danced and how it is mixed; it plays, and *Find it on the world* walks to the back room and puts the needle on its birthplace. |
| The World | A record-earth on a pedestal under a bell jar: the coastlines on Gleason's layout (the North Pole at the label, Antarctica as the ice at the rim, the parallels as grooves), a pin where each genre was born, a small sun hung over the place where it is noon right now, lighting the day side. Drag the record to turn it, drag the tonearm onto a place, tap a pin, or press a place in the list (keyboard, screen reader, or no WebGL): the record turns the place under the needle, which comes down and plays it. |
| Practice | The Camelot wheel: a bachata on deck A in 8A, a dembow on deck B turned round the wheel — neighbours blend, strangers clash, and the wheel says why. Beside it, two techno records apart in tempo and in step: match them with the pitch fader and a nudge, by ear; a meter confirms it after two seconds together. |
| Makers | The newest packs from Outboard, free, with what may go on the shelf and what is coming. |
| Café | Talkback's busiest threads as tables, and its topics on the board. |
| Wishes | The wishlist as slips on a cork board, the built ones stamped. |
| Window | Every way to pay less, and none a countdown: Hobbyist free, the trial, the regional price for where the visitor is, half for students and teachers, upgrades at the difference, discounts never stacked. |
| Till | The download, and each edition's price for where the visitor is, by plan; trying and buying go to the box office (`/island/#/taquilla`). |

**How it is built.** `shop/index.html` and `src/shop/`, a third Vite page
beside the Signal Path and the island, reusing what they already have: the
island's synthesiser (`lib/audio/engine.ts`, which gained parts that can be
switched off one by one, a pitch fader and a per-deck key shift), its
genres, the catalogue and price code, Outboard's previews and the sun's
formulas. `sound.svelte.ts` makes the shop one record player: whichever room
plays something takes it over. The record-earth (`src/shop/world/`) is
three.js, loaded only when the back room is reached and only if the browser
draws WebGL; it draws only while that room is on screen and something moves,
and drops to fewer pixels and no idle spin if frames come slow. The
paintings in `public/shop/art/` were generated with FLUX.2 [klein]. Licences
are in [RESEARCH.md](../app/docs/RESEARCH.md#the-website-website).

**Proven here:** the arithmetic in `test/shop-world.test.ts` and
`test/shop-practice.test.ts` — Gleason's layout, every place reachable by the
arm and brought exactly under the needle from any turn, the painted
coastline meeting the pins (a mutant without the projection's pole centre
fails it; that was a real defect, found by looking at the painted record),
the Camelot numbers, the beat offset. In a browser (`e2e/shop.spec.ts`, six
journeys): the question and the band, a sleeve that finds its place, the
needle down and lifted, the wheel and the pitch fader, the aisle by
divider, arrow key and address, and every room on a phone without sideways
scrolling; two mutants (the world not listening for a place; the needle
reading the record at the wrong turn) fail them. Screenshots of every room
on desktop and phone were looked at.

**Not proven:** that any of it *sounds* right — this container has no audio
device; the tests check only that what should play is told to and what
should stop does. The record-earth was seen only through a software
renderer, slowly; its frame rate on a real GPU and a phone is unmeasured.

## What has been proven, and what has not

**Proven here:** the Worker's logic (37 tests, the regional rule mutated
twice), the island in a browser (four Playwright journeys, one mutated), the
demo checkout end to end in production — including a refused regional claim
(a US card with a Dominican address) — and **the whole link from a running
djmanzo to the live site**: the application asked for a code, the code was
approved as a buyer, djmanzo fetched the licence, activated it, verified the
production signature offline and showed it; signing out freed the seat on
the site. The test accounts were deleted from production afterwards. (That
was this branch's first sign-in, `dj_app::account`, since folded into
`dj_app::licence`; djmanzo signing in through the protocol the site serves
now is proven against the Worker in tests, not yet from a running djmanzo
against the live site, because no build names it yet.)

**Not proven:** any real payment or real provider sign-in — no keys exist
yet. Blog drafting could not be tried in production: the Cloudflare
account's Workers AI daily allocation was already spent by its other Workers,
and no `ANTHROPIC_API_KEY` is set. The desk reports that failure in words, as
it should.

**The Signal Path's guide has not spoken through Claude** — there is no key
here. What is proven: the Worker's half against a stand-in model (actions
that name nothing real dropped, the caps per visitor and per day, the
fallbacks, the prompt carrying every fact at its status — four mutants fail
those tests), and the page's half in a browser with the guide's answers
played from the page's side (the path re-dressed at once, offers as
buttons, the scripted questions taking over when capped). How Claude
actually talks, and what a turn costs, will be known only once the key is
set. The weather is real: `wrangler dev` asked MET Norway for Linz and got
its answer.

## Activations: a licence on up to three computers (24 October)

The owner's rule: a licence belongs to the person, not to a provider — any
sign-in linked to the same verified e-mail address reaches it — and is
activated on up to `MAX_ACTIVATIONS` computers at once (three unless set).

- `POST /licence` takes `device: {id, name, os}` from djmanzo: a random id
  it keeps beside its licence (never a hardware fingerprint), the
  computer's name and its system. The same id signing in again keeps its
  place, and its old renewal token stops working; a new computer past the
  limit is refused with 409 and a sentence pointing at the account page.
  A djmanzo too old to send a device counts as a new computer each time.
- The account page lists the person's computers (`GET
  /api/me/activations`), each with *Remove* (`DELETE
  /api/me/activations/:id`). Removing one forgets its renewal token, so
  that djmanzo's next `POST /renew` is answered 401 with `revoked: true`,
  and it forgets its licence: the Hobbyist edition from its next start,
  never mid-set. Offline, an activated djmanzo keeps working as before.
- `POST /signout` frees the computer's place too.
- A renewal token from before activations becomes an activation of its own
  at its next renewal, whatever the limit, so nobody signed in is locked out.

Code: `worker/activations.ts`; tests: the two activation cases in
`test/flow.test.ts` (mutation-tested: lifting the limit fails the first;
so does keeping a removed computer's token and skipping the activation
check together).

## Seven languages, and a welcome for every look (24 October)

The site speaks English, Spanish, Brazilian Portuguese, German, French,
Italian and Japanese: English, and the six languages most of the world's DJs
and DJ-software buyers read. The flag beside the look picker
(`SiteBar.svelte`, `Flag.svelte`) switches it. The site picks the language in
this order: the address (`?lang=de`), the visitor's earlier choice (kept in
this browser as `djmanzo:lang`), the first of the browser's languages the site
speaks, and otherwise English. The page carries the matching `lang` tag
(`pt-BR` for Portuguese). Switching rebuilds the page where it stands
(`{#key}` in `App.svelte`), so the headings split into words for their
entrance are whole again, in the new words.

- **Phrases**: `src/v4/i18n/strings.ts`, read with `t(key)` from
  `i18n.svelte.ts`. English is complete. A phrase missing in another
  language shows in English, and the language menu says so. Translated so far:
  the bar, the Download button and screen, the road ahead's frame, the footer
  and the soon tags.
- **The welcome**: `src/v4/i18n/welcome.ts` holds the first screen's two lines
  and paragraph, written for each of the nine looks in each of the seven
  languages (63 in all). They are written for that DJ, not translated word for
  word: the club look ends at Sunday noon in German and at the first train in
  Japanese; the tropical look starts at the colmado in Spanish and at a zouk
  in French. Each says what a DJ expects, then what is new for that scene,
  then invites them with a smile. Only features that ship are promised.
- **Tests**: `test/i18n.test.ts` checks that no translation has a key English
  lacks, that the `{blanks}` match, that every first-screen phrase is
  translated, and that every welcome exists, fits, differs per look and is not
  left in English. The browser test picks German from the flag and checks
  that it is kept.
- **Since then** (25 October), one typed dictionary per part, each
  `Record<Lang, …>` checked by `test/sections-i18n.test.ts` for the same
  keys, markup and `{blanks}` as English and nothing left in English:
  the home sections (`sections.ts`, `home.ts`), the account and sign-in
  (`account.ts`), the features page (`featurespage.ts`), the requests,
  forum and marketplace frames (`pages.ts`), pricing, checkout and the
  editions table (`pricing.ts`), and the support form, the sign-in toast
  and a screenshot's buttons (`bits.ts`). The features themselves are
  `facts/<lang>.ts`, fetched only when that language is chosen. The
  screenshots' captions, descriptions and 54 numbered spots are
  `screens.ts` (`test/screens-i18n.test.ts`: every screen and spot, the
  numbers kept); the look picker's regions and ornaments are `looks.ts`,
  and the visitor's country is named by the browser in their language.
  French is set with a narrow no-break space before `? ! : ;`
  (`test/french.test.ts`).
- **What stays in English**: djmanzo's own labels (SAFE, Shuffle, the
  activities, presets, workspaces, the keys under Space), because the
  application shows them in English; and what people write in the forum and
  the marketplace.
- **For search engines**: `/` and `/features` render in every language at
  `?lang=xx` (`src/v4/i18n/seo.ts`, `worker/seo.ts`): the page's title,
  description and words in that language, the features in the facts' own
  translation, `<html lang>`, and every language named to the others with
  `hreflang` plus an `x-default`. `/sitemap.xml` lists all fourteen.
- **Talkback and Outboard** (25 October): the forum's and the
  marketplace's frames, the sign-in they ask for, the report form, the
  communities, groups, flairs and trust levels by id, the kinds of pack
  and those coming (`i18n/talkback.ts`, `i18n/outboard.ts`), and "3 h
  ago" in the visitor's language (`Intl.RelativeTimeFormat`).
- **Next**: the legal pages (imprint, terms, rules, privacy), which stay in
  English until a translation can be checked by someone who reads the law
  in that language.

## Release notes, every version, in the visitor's language (24 October)

The owner's rule: every commit to djmanzo is a patch version, every
feature a minor version built for every system, and every push carries
release notes in the seven languages the site speaks. They are djmanzo's
`contracts/release-notes.json`. djmanzo's own test holds them to its
version and to all seven languages.

- **The Worker** reads that file from djmanzo's `main` with
  `GITHUB_RELEASES_TOKEN` and keeps it ten minutes (`worker/notes.ts`,
  `GET /api/release-notes`). It keeps only versions that have a date and
  English notes, and marks a minor or major version `built`. When GitHub
  refuses, it answers 502 with GitHub's reason.
- **`/releases`** (`pages/Releases.svelte`) shows every version newest
  first, like a tracklist, in the visitor's language. A language a
  version lacks falls back to English. A minor version is drawn as a
  record, "built for every system", with Download beside it. A patch is a
  smaller line, "in the next build". `/releases#v0.50.0` links to one
  version. The Worker also renders the page in English for search engines,
  and it is in the sitemap.
- **What's new** on the home page shows the three newest versions from the
  same notes, each linking to its place on `/releases`. The footer links
  to the page.
- **A trap found driving it:** a refused `fetch` whose body is never read
  stays open in Chromium. The page then never reaches network idle, and
  the phone test timed out. Both readers now read the body of a refusal
  too.
- **Tests:** `test/notes.test.ts` covers the shape the Worker keeps, the
  route with GitHub stood in for (token sent, cached, a refusal said and
  asked again), and djmanzo's own file read whole from `app/`. A browser
  test covers the page in German, the English fallback, and the footer
  link in Japanese. Mutation-tested: showing the notes only in English
  fails it.

## Gifts, grants and the crew password (24 October)

The owner asked whether the site can create licences and redemption
codes, whether a gift can be bought, and whether the crew can give a
licence to a specific account. The first two already existed: a licence
on every paid order, signed vouchers (§135) and promo codes. The rest is
new:

- **A gift, bought at the shop.** *Buy it as a gift* sits under the
  promo code. It is offered for *Buy once* only, because a subscription
  would go on charging the giver. The buyer may name the person by e-mail
  address and add a note. Paying mints a signed gift voucher for the
  edition (100 %, `MANZO-GIFT-…`) instead of a licence for the buyer.
  The voucher is held to that address if one was named, and carries
  "A gift from <name>: <note>". The buyer gets the line and a
  `/redeem?voucher=…` link to send, and *Gifts you bought* on the Account
  page shows each gift and whether it has been taken. A gift is never
  priced as an upgrade from the buyer's own licence. Every way to pay
  makes one (card, PayPal, a bank transfer marked paid, a crew code that
  makes it free) through `checkout.issue`, idempotently.
- **The demo checkout's gift is a rehearsal.** The demo takes no money,
  so its voucher is real and signed but past its last day before it is
  made. djmanzo and `/redeem` both refuse it, and the screen says so.
- **The crew grants a licence** straight into an account under
  Backstage → *🔑 Grant a licence* (`POST /api/admin/licences`). The
  account is named by e-mail address, id or sign-in (`github:…`). The
  licence can be bought once, monthly or yearly for a number of months,
  or a trial. Nothing is paid or redeemed, and an order with provider
  `grant` records who granted it and why.
- **The crew password** is set and changed under Backstage →
  *🔒 The crew's password* (`GET`/`PUT /api/admin/password`). There is no
  default. It is kept as a salted PBKDF2 hash (100,000 rounds, the most a
  Worker runs). `/api/auth/owner` takes it or `ADMIN_TOKEN`, with ten wrong
  tries a quarter of an hour per address (right ones do not count). `/backstage` leads to the island's
  Backstage. How to get in is in SETUP.md. (Since 12 December the password
  is only the second key of an account on Backstage's list; see
  [Backstage for a list](#backstage-for-a-list-and-not-there-for-anyone-else-12-december).)
- **Tests:** `test/gift.test.ts` covers the gift's line, holder and note;
  no licence for the buyer; taken by the right person only; a gift is
  never a subscription or an upgrade; the demo's rehearsal is refused; the
  grant by e-mail, id and sign-in, and its refusals; the password has no
  default, is set, changed, hashed and throttled. Two browser tests cover
  a gift at the shop (in German) shown in the account, and Backstage:
  password set, used to come in, a licence granted. Mutation-tested: a
  gift that issues a licence, a password check that lets anything in,
  and a demo gift that is not a rehearsal each fail them.

## Payments, set in Backstage (24 October)

The owner asked for real payment integration, configurable in the admin
section: card paying out to their Wise account, Apple Pay, Google Pay and
PayPal, for an Austrian sole trader. SETUP.md, "Payments", has the
recommended setup step by step. In short: one Stripe account whose card
form takes cards, Apple Pay and Google Pay, plus PayPal and EPS once they
are switched on in Stripe, all paying out to the Wise EUR IBAN. The
direct PayPal integration stays as an alternative, and a merchant of
record (Stripe Managed Payments, Paddle) is the move when VAT in many
countries becomes the burden.

- **`worker/payments.ts`.** Backstage → *💳 Payments* sets the Stripe and
  PayPal keys, the bank-transfer details, demo mode, and whether the card
  form offers Apple Pay and Google Pay.
  - **Storage.** Values are kept in KV (`config:payments`) encrypted with
    AES-GCM, under a key derived by HKDF from `LICENCE_PRIVATE_KEY` (or
    `ADMIN_TOKEN`), so a KV dump alone gives away no key. If that secret
    changes, the settings are reported unreadable rather than guessed at.
  - **Precedence.** A value set here wins over the Worker secret of the
    same name, and clearing it falls back to that secret. `handle` lays
    the settings over the env for each request (read at most every thirty
    seconds per Worker), so every existing reader of `env.STRIPE_*` and
    `env.PAYPAL_*` follows without change.
  - **What Backstage sees.** Each field's source, and a secret only as
    its last four characters.
  - **Checks.** `PUT` refuses what is not a key, and a live key paired
    with a test key. *Check the connections* asks Stripe's `/v1/account`
    (country, charges, payouts, the payout bank's last four digits) and
    whether this domain is registered, and asks PayPal for a token. *Register
    this domain* calls Stripe's `payment_method_domains`, which Apple Pay
    needs.
- **The card form** offers the wallets Backstage allows. A method that
  leaves the page (PayPal through Stripe, EPS) returns to
  `/pricing?order=…#checkout`, which finishes the order. The webhook
  finishes it too, if the buyer never comes back. The buyer's country for
  the regional price comes from the card (Apple Pay and Google Pay carry
  one), from the PayPal payer, or is Austria for EPS.
- **Tests:** `test/payments.test.ts` covers connecting Stripe without a
  deploy (the card form appears, the demo steps aside); a secret shown only
  by its end and unreadable in KV; precedence over a Worker secret and the
  fall-back; refusals; the wallet switches; unreadable after the secret
  changes; the checks and the domain registration with Stripe and PayPal
  stood in for. A browser test sets test keys in Backstage and puts the
  demo shop back afterwards. Mutation-tested: without the overlay, five of
  them fail.
- **Not proven here:** no real payment has been taken. No Stripe or PayPal
  account was reachable from where this was built. The first live payment
  is the proof: buy something small with a real card and refund it.

## Sign-in for the owner, and every provider's keys in Backstage (25 October)

- **The owner's own accounts are the crew.** `ADMIN_GITHUB_IDS` (the
  owner's GitHub account, by its numeric id) and `ADMIN_EMAIL_HASHES` (the
  SHA-256 of the owner's address, so the address is not in this public
  repository) are Worker variables in `wrangler.jsonc`: signing in with
  either opens Backstage, with no token or password first (until a crew
  password is set: then it is a second key, see 26 October). `/admin` leads
  there as `/backstage` does, and the account page shows a Backstage button
  beside Sign out to the crew. (Since 12 December these two are the floor
  of a list, also written in the code, and `/admin` is no address; see
  [Backstage for a list](#backstage-for-a-list-and-not-there-for-anyone-else-12-december).)
- **No default password is written down here.** The owner's chosen one is
  set in Backstage → Crew password (ten characters at least): a short
  password, or even its hash, published in a public repository could be
  guessed offline.
- **Sign-in keys set in Backstage** (`worker/signin.ts`), kept as the
  payment keys are: each provider's fields, the exact address to register
  at the provider, and its console and steps. Thirteen providers: Google,
  Apple, Facebook, Instagram (professional accounts only — Meta ended
  sign-in for personal ones in December 2024), Microsoft, X, TikTok,
  LinkedIn, Twitch, Discord, GitHub, LINE and Patreon. Spotify is not
  offered: since May 2025 its sign-in serves a few allow-listed people
  unless the app belongs to a registered business with 250,000 monthly
  users. djmanzo 0.51.0 knows all thirteen and offers the ones the site
  has switched on.

## The deck's music (25 October)

The deck plays a loop for each of fifteen genres, made for this site with
ACE-Step 1.5 and taken apart with Demucs into drums, bass and the rest
(`tools/loops/README.md` says how, and under which licences). A genre with
a loop plays its three stems as three looping buffers through the deck's
EQ and fader, each stem's gain its switch; the waveforms draw the loop's
measured shape (`src/v4/loops.ts`). A genre without one — a country's own,
where a look names one — still plays the synthesiser's sketch. The stems
section names the parts drums, bass and the rest, as djmanzo does (its
vocals are a fourth; the site's music has none), and credits the tools.

- **Two formats.** Each stem is AAC (`.m4a`) and Opus (`.webm`). Chromium
  built without its proprietary codecs cannot decode AAC at all (the
  Chromium the browser tests run in could not), nor can Firefox on a Linux
  without them; such a browser is given the Opus files (`aacPlays()` and
  `fileOf()` in `src/v4/loops.ts`), and a browser that claims AAC and then
  fails to decode it is given them too. Both are encoded from the separated
  stems, not one from the other.
- **The seams** are measured, not assumed: every loop is a whole number of
  bars at the tempo its onsets agree with (`tools/loops/README.md`).

## One site (25 October)

Every area of the earlier sites is now a page of this one, and the earlier
sites are gone.

- **Backstage** is `/backstage` (`src/v4/pages/Backstage.svelte`, moved
  from the island whole): every crew panel — the shop's numbers, codes,
  vouchers and grants, wishes to stamp, words to read before they go
  public, transfers, the blog desk, the payment and sign-in keys, the
  crew's password, the owner's videos. `/admin` leads there. The Worker
  renders it as a page no search engine lists. (Since 12 December the
  Worker renders it as the ordinary 404 for everyone, and `/admin` leads
  nowhere.) It keeps the island's form
  parts, in this site's colours. It stays in English, as the crew's corner.
- **The owner's videos** show on the home page under *See it played*
  (`sections/Videos.svelte`, `src/v4/videos.ts`), tagged in Backstage with
  the part of the page each shows; a video tagged with a Signal Path stage
  before today lands where that stage's subject now is. Nothing is fetched
  from YouTube before play.
- **Compared** (`/compare`, the island's arena), **Kinds of nights**
  (`/nights`, the gig board) and **People** (`/people`, the plaza:
  testimonials, mixes, the conversation, telling a friend) are pages, in
  the footer, in all seven languages (`i18n/compare.ts`, `nights.ts`,
  `people.ts`). The comparison now says Windows runs, in beta.
- **Removed**: the island's, the Signal Path's and the shop's entry pages,
  the code only they used (76 files) and the tests that drove only them.
  What this site still uses from them stays where it was:
  `src/signal/auxiliary/` (Outboard, Talkback, the report and sign-in
  prompts), `src/signal/shots.ts` and the shop's checkout.

## Windows, flavours and beta (25 October)

The owner installed djmanzo on Windows and it works, so the site says so.
The title is *DJ and karaoke software in different flavours* (the
editions); the hero, the description, the download notes and the
structured data name Windows, macOS and Linux, and say beta. The Windows
feature is shipped, with the caveat that one person has tried it so far,
and the wishlist's *Windows build* turns to shipped by itself
(`SEED_VERSION` 3). No Windows version number is claimed: none was
reported.

## The crew's password as a second key (26 October)

- **What the owner found.** Signed in with their own GitHub account, they
  set a crew password in Backstage, and Backstage still opened at once: a
  crew account (`ADMIN_GITHUB_IDS`, `ADMIN_EMAIL_HASHES`, `ADMIN_EMAILS`)
  was a key on its own, and the password only one more door beside it.
- **Now, once a password is set, a crew account needs it too.** `isAdmin`
  (`worker/auth.ts`) lets a crew account in on its own only while no
  password is set; after that, only a session whose `crewUntil` has not
  passed. Giving the password at `/api/auth/owner` while signed in with a
  crew account sets `crewUntil` on that browser's session for
  `CREW_HOURS` (12) and keeps the account as it is, instead of switching to
  the "Owner" account. Setting the password (`PUT /api/admin/password`) does
  the same for the browser that set it, which has just typed it.
- **Unchanged:** `ADMIN_TOKEN` as a bearer, and the password or the token
  given without a crew account (which signs in as "Owner"), still open
  Backstage; nobody else does. (Until 12 December: since then the password
  without a listed account opens nothing.) `/api/me` now also says `crew`, so the
  account page keeps showing the way to Backstage and Backstage says why it
  is asking for the password.
- **Fixed on the way:** the password form's "Again" field asked for 12
  characters while the password needs 10, so a 10- or 11-character
  password could not be confirmed.
- **Tests:** `test/crew.test.ts`, "once the crew's password is set": the
  setter's browser stays in; the same account in another browser is
  `crew` but not `admin`, refused overview, refused a wrong password, then
  let in by the right one as the same account; another signed-in person and
  an anonymous browser are refused every Backstage call. Breaking each of
  the three pieces (`isAdmin` ignoring the password, the setter's browser
  not kept open, the password not opening a crew account's browser) fails
  the test.

## Who the people are, and Windows beside macOS and Linux (26 October)

- **Backstage → 👥 People** (`GET /api/admin/people`, crew only) lists every
  account the overview's "people" counts, newest first: its name, how it
  signs in, its confirmed address, since when, its licences, and whether it
  is crew or the "Owner" account. The owner asked who the "2 people" were
  when they thought it was only them: an account is made by each first
  sign-in (one person with GitHub and Google under the same confirmed
  address is one account), and the crew's password or token typed with no
  crew account signed in signs in as "Owner", a second account.
  `test/crew.test.ts` holds the list to the three accounts a site with the
  owner, another person and the token has, each marked as it is, and shut
  to anyone else (both broken on purpose: the test fails).
- **The home page's row** under the welcome now has Windows beside macOS
  and Linux, native on all three (the owner runs it on Windows), and adds
  the Apprentice, Karaoke and Auto-Pilot · AI editions, in all seven
  languages: seven cells in a row, the platforms across two columns when
  the row wraps so every row is full.

## Orders in full, and Insights (26 October)

- **The owner asked** whether the order they found was real or one of the
  session's tests. None of the tests touch the live site's store (they run
  against `wrangler dev`'s local one); the live overview showed one bank
  transfer waiting and nothing paid. **🧾 Orders** now says who placed each
  order (name, address, how they sign in), what it came to (list, regional,
  discount, promo, credit, total), the country it was priced for and why,
  its licence, gift or grant, and a link to the payment in Stripe's
  dashboard. It filters by state, way to pay and words, exports CSV, and
  calls off a waiting order (`POST /api/admin/orders/:id/cancel`, which
  also cancels a Stripe payment left half-done). Free trials, the crew's
  grants and rehearsals are orders at nothing, hidden unless asked for,
  and no longer counted as "paid orders" on the overview (`paidFor`).
- **📈 Insights** (`worker/insights.ts`, `src/v4/insights.ts`, D1 table
  `hits`, migration 0004) shows what visitors look at and look for: visits
  a day, pages with their time and how many came in or left there, the
  commonest ways through the site, what was searched for (features,
  hardware, wishes) with what found nothing marked, what the assistant was
  asked in visitors' own words, what was pressed (downloads by system,
  editions, plans, the trial, checkouts by way, sign-ins by provider, the
  deck, looks and languages, links out), how far down the home page people
  get, the steps from a visit to a purchase, and language, look, country,
  device and the site people came from. **Where to look first** turns it
  into rules of thumb once there are twenty visits; **Ask the site's AI**
  sends the same aggregate numbers (nothing about anyone) to the site's AI
  for its reading.
- **Kept without knowing who anyone is.** No cookie, nothing stored in the
  browser; a visit is a SHA-256 of the day's random salt (KV, two days),
  the address and the browser's name, cut to sixteen hex digits, so it
  cannot be turned back into an address nor followed into the next day.
  The address is never stored; e-mail addresses and phone numbers are taken
  out of what is typed; Global Privacy Control, Do Not Track and robots
  (headless browsers included) are not counted; rows go after 90 days. The
  privacy notice says all of this (`shared/legal.ts`).
- **Tests:** `test/insights.test.ts` holds a recorded visit to its pages,
  times, path, searches (found and not), the assistant's question with the
  address and number taken out, sections, devices and funnel; the robot,
  GPC and DNT not counted; no address or cookie anywhere; the same browser
  the next day a new visit; the rules of thumb; crew only (breaking the GPC
  check, the address scrubbing or the daily salt fails it).
  `test/orders.test.ts` holds the orders' rows and calling off (breaking the
  "waiting only" rule fails it). The browser test sends a real visit from an
  ordinary browser and finds its search in Backstage, with no cookie or
  storage left behind (removing the send on leaving fails it).

## Paying: the address confirmed first, e-mails, and where an order stands (26 October)

- **The owner asked** that a confirmed payment bring the licence and send
  it to the buyer, that the buyer confirm their address before paying,
  that a receipt, the licence key and word of a payment under way go to
  it, and that the checkout end by saying what happened, where the buyer
  stands and what comes next — and that only the Stripe ways to pay that
  are on in the account and actually work be offered.
- **The address** (`User.contact`, `worker/mail.ts`, `src/shop/Contact.svelte`):
  shown before any way to pay. The address the sign-in provider confirmed
  is confirmed at a press; any other by a six-digit code (30 minutes, five
  tries, five codes an hour). `POST /api/me/contact`, `…/confirm`. Paying
  (Stripe, PayPal, transfer) without it is refused (428). Without e-mail
  set up, an unconfirmed address is kept, since nothing could confirm it.
- **E-mail** through Resend (`RESEND_API_KEY`, `MAIL_FROM`, `RECEIPT_NOTE`,
  in Backstage → Payments), in the buyer's language (`worker/mailwords.ts`,
  seven languages): the code; a bank transfer's details at once; a payment
  the bank is still clearing; and, once paid, the receipt (order, date,
  item, discount, total, how it was paid, seller from the imprint, the
  receipt note) with the licence key djmanzo takes under Settings →
  Licence, or a gift's link. Each is sent once and noted on the order
  (`Order.mailed`); one that cannot be sent never stops a payment.
- **Where an order stands** (`src/shop/Status.svelte`, `src/v4/i18n/status.ts`):
  paid, waiting for a transfer (with the bank details and a copy button),
  or paid and being cleared — what happened, where the buyer stands, what
  comes next (download now, start the trial, the licence arriving in the
  account by itself), and whether and where it was e-mailed.
- **Stripe** (`worker/payments.ts` `stripeMethods`, `worker/checkout.ts`):
  the account's payment method configuration, read every ten minutes
  (KV), crossed with what this checkout finishes: for one payment card
  (Apple Pay, Google Pay), Link, EPS, PayPal, SEPA Direct Debit, iDEAL,
  Bancontact; for what renews card and Link. The card form is given
  exactly those (`paymentMethodTypes`) and the server refuses any other.
  Fixed on the way: a one-time payment no longer attaches its payment
  method to the customer first (Stripe refuses that for EPS and the like,
  so they failed before charging); a payment Stripe says is `processing`
  (SEPA) is no longer marked failed but waits, and the webhook issues its
  licence and receipt (a subscription's first invoice paid later too); a
  debit carries its mandate (the buyer's address and browser); a
  subscription is held to the way it was paid. Test-mode keys make
  rehearsals: the licence is a demo's, the receipt says [test].
- **Dodo Payments** (`worker/dodo.ts`, `worker/checkout.ts` `dodoCreate`,
  `dodoFinish`, `dodoWebhook`), optional, beside Stripe: offered when its
  key and a product for the buyer's currency are set (`DODO_PRODUCT_EUR`,
  `DODO_PRODUCT_USD`, one-time pay-what-you-want products). The order's
  quoted price is laid on the product (`product_cart[].amount`, in cents),
  with the order in the metadata; the buyer pays on Dodo's page and comes
  back to `/pricing?order=…&via=dodo`, where the Worker asks Dodo for the
  payment (by the id Dodo adds to the address, else by the checkout
  session) and finishes the order only with that order's own payment.
  Dodo charges before the card's country is known, so the regional price
  is proven afterwards (`card_issuing_country`, `billing.country`): a
  payment that does not back it is refunded in full (`POST /refunds`;
  if Dodo refuses, the order waits for the crew) and the buyer told the
  price they can show. A payment still clearing waits, as SEPA does with
  Stripe. Every plan is a prepaid term that does not renew. The webhook
  (`/api/webhooks/dodo`, Standard Webhooks: HMAC-SHA256 over id, timestamp
  and body, five minutes, each delivery read once) finishes a payment
  whose buyer never came back, marks a failed one, and on a refund takes
  the licence back, or the gift if it has not been taken. A test key
  makes rehearsals (a demo's licence, a [test] receipt). *Check the
  connections* asks Dodo for the key and each product, and warns when a
  product is priced in another currency or has pay-what-you-want off.
  `test/dodo.test.ts` stands in for Dodo's API as documented; nothing here
  has been run against Dodo itself.
- **Tests:** `test/checkout-mail.test.ts` buys end to end against Stripe
  and Resend stood in for by their APIs: the code, wrong codes, the 428s;
  a transfer's e-mail and, after "mark paid", the receipt with the licence
  key, once; nothing e-mailed without Resend; a card bought once (no
  attach, held to the card, licence, receipt naming "Visa …4242"); SEPA
  (mandate, waiting, "on its way" in Spanish, then the webhook's licence
  and receipt); Klarna refused; a subscription attached and held to the
  card. Breaking the no-attach rule, the address gate or the processing
  state fails them. The browser test confirms an address by code and reads
  the waiting card (showing the checkout before the address fails it).
  Nothing here has been run against Stripe or Resend themselves: that
  needs the owner's keys (SETUP.md, *Rehearsing without real money*).

## The deck's music in XL, five local genres a look, and the booth (26–27 October)

- **XL.** The owner asked for ACE-Step 1.5 XL. The fifteen loops were made
  again with its XL turbo model (`tools/loops/README.md` says how and why
  turbo rather than SFT); listening files with the old take first and the
  XL take second were made for the owner, loudness-matched, since nothing
  here can say which sounds better. Measured: the XL takes are wider in
  stereo in every genre measured and brighter in five of eight; none clips.
  The Opus files are now encoded from the stems themselves, not from AAC.
- **Grooves by region** (`src/v4/skins.ts`): each look offers five of its
  region's own genres, three heard all over the world (shared between
  looks: house, pop, hip-hop, techno, EDM, afrobeats, reggaeton,
  dancehall) and one or two specials. In the look of the visitor's own
  part of the world their country's genre comes first, even where it is
  not among the five (kompa for Haiti, baile funk for Brazil, soca for
  Trinidad, highlife for Ghana…); a look picked from elsewhere leads with
  its own, even when it shelves the visitor's genre among its common ones
  (a German in the neon look does not get techno first). Forty new genres in
  `src/lib/genres.ts`, each with its roots, rooms, dance, mixing habit and
  a pattern for the synthesiser; each gets its own XL loop
  (`tools/loops/jobs.json`, 57 jobs), and a genre appears on the deck once
  its loop is made. The deck groups them: *Here*, *Everywhere*, *Special*.
- **The booth** (`src/v4/booth/`), opened under the deck: a record that
  spins at 33⅓ with the pitch, stops on a brake and spins back on a rewind,
  and scratches when dragged; four beat lights; the three stems' faders
  with live meters; Low, Mid and High (to a kill), Filter, Echo, Space and
  Pitch (±8 %) knobs (drag, arrow keys, double-click to centre); Brake,
  Rewind (the dancehall pull-up), Roll (held, an eighth repeating) and
  Build & drop (two bars of rising filter and a riser, then the drop on
  the one). **The sampler** has eight pads a bank: *Everywhere*, the
  look's region, a wedding, an anniversary in a club, a colmado party and a
  US party — 52 sounds made in the browser (`sounds.ts`: oscillators,
  filtered noise, Karplus–Strong strings, inharmonic bells), so nobody's
  recording is used. A pad plays on the next sixteenth (*Tap*), goes round
  on the beat's grid (*Repeat*, ⅛ by default) or on every bar's one (*In the
  loop*). *Your voice* records up to four seconds through the microphone,
  trims and levels it, and puts it on a pad with its own pitch knob; it is
  kept in the page's memory only and never sent. Pads and moves go through
  the deck's effects. Seven languages (`src/v4/i18n/booth.ts`).
- **Tests:** `test/booth.test.ts` (every bank's sound exists and is named
  in every language; the recording trimmed and levelled; each look's 5 + 3
  + 1–2 genres exist and are generated, and the common ones are common —
  which caught EDM common in one look only). `e2e/booth.spec.ts` renders
  every sound in Chromium (heard, finite, not blasting, over in five
  seconds) and drives the booth with the loop: a knob by keyboard, a fader,
  brake, rewind, build & drop, a pad, a pad going round and stopped, and a
  voice from Chromium's pretend microphone on its pad. It found two faults:
  a waveshaper curve of even length left the air horn humming after it
  ended, and the filtered noise ran out of its two-second buffer before a
  long envelope did (the wave was nearly silent); the curve now has an odd
  length and the noise loops.
- **The style genome** builds a node from every genre note; the deck's new
  "EDM" genre replaced the genome's EDM *family* of the same name (and with
  it electro swing's inheritance). A family or a deeply written genre is
  now never replaced, the new genres have families, and twelve of them were
  given a theme and skin pair djmanzo actually offers together.

## Seventeen languages, and the one read where the visitor is (27 October)

The owner asked for Chinese, more Asian and African languages, and Hebrew,
and for the language to follow the region: English by default, but first
the language most probably read where the visitor is.

- **Which language** (`src/v4/i18n/where.ts`): each country lists the
  languages the site speaks that are read there, the most probable first;
  where the country's own is not spoken by the site, the closest stands in
  when its readers read it (Indonesian for Malay, Thai for Lao, Hindi for
  Nepali, Turkish for Azerbaijani, French for Haitian Creole). An unlisted
  country, and an unknown one, is English. The browser breaks a tie between
  a region's own languages (a Swiss browser in French, a Kenyan one in
  English) but does not override the region otherwise. A choice in the
  picker, or `?lang=`, overrides all of it and is kept. The language settles
  with the look, once the edge's country is known; the picker lists the
  region's languages and English first, then every other in two columns.
- **Packs** (`src/v4/i18n/packs.ts`, `packs/<lang>.ts`): the seven languages
  the site was written in stay in the page; the ten new ones — Chinese
  (Simplified), Hindi, Arabic, Indonesian, Korean, Vietnamese, Thai,
  Turkish, Swahili and Hebrew — are a file each, fetched only when chosen
  and put into the dictionaries before the page switches, so nobody carries
  all seventeen. What a pack does not cover yet reads in English, and the
  picker says so; `test/packs.ts` lists each pack's parts still being
  written, and the tests hold every pack to exactly that list, so it can
  only shrink. The server-rendered pages (`?lang=zh`), the hreflang
  alternates and the sitemap cover a pack's language once its words are in
  `seo.ts`. The e-mails (`worker/mailwords.ts`) are in all seventeen since
  31 October, Hebrew and Arabic laid out right to left; a language added
  later is written to in English until its words are there.
- **Right to left** (Hebrew, Arabic): `<html dir="rtl">`, the bar and its
  menus on logical sides, the skip link moved off the start side (off the
  left it made a right-to-left page 9 999 px wide and blank — the browser
  test now measures that). Each paragraph takes its direction from its own
  first letter, so a part still in English reads left to right with its
  full stop where it belongs; a Hebrew or Arabic phrase that opens with a
  Latin word ("djmanzo …") is given a right-to-left mark when its pack is
  installed. The deck's waveform keeps the played part on the left, as
  every DJ application draws it.
- **On a phone** the bar's menus (looks, language, download) open across
  the screen under the bar, whichever side their button is on; the
  language menu, wider for seventeen, had run off the edge.
- **First:** Chinese and Hebrew, with the home page — the bar, the welcome
  written for each of the nine looks, every section, the booth, the
  screenshots' words and the assistant's ready answers — and the server
  pages' words. The other eight follow, then the shop, the account, the
  features and the forum for all ten. The translations were written for
  this site, with each scene's own words for things; a native speaker's
  read is still worth having before anything is printed.
- **Arabic** (Modern Standard, from the Gulf to the Maghreb) followed, the
  second language read right to left. A country's welcome over the hero
  is written in Latin letters so anyone can say it ("Ahlan wa sahlan!");
  where the page speaks that country's language it now shows the welcome
  and the floors' music in the language's own script (`shared/flavours.ts`
  `native`: Arabic for Egypt, Morocco, the Emirates and Saudi Arabia;
  Hebrew for Israel; Chinese for China and Taiwan; Hindi, Japanese, Korean,
  Thai, Vietnamese, Turkish and Swahili). China, Taiwan, Israel, Turkey,
  Vietnam, Tanzania and Saudi Arabia have welcomes of their own now.

## The booth as gear, and quiet when it is put away (27 October)

- **Put away, it is quiet.** Closing the booth, leaving the page, minimising
  the window or bringing another tab to the front stops everything. The deck
  stops and the pads stop going round. What the sampler had scheduled is
  cut, and a build on its way does not land. The knobs and the effect go
  back to rest. The echo's and the reverb's tails are not heard: the engine
  has a gain after its master that `silence()` closes, the echo stops
  feeding itself while what is left runs out unheard, and then the audio
  clock is let sleep until the next play (`engine.ts`, `booth.svelte.ts`
  `fold`, `App.svelte`).
- **The player is a CDJ's top.** It has a cue and a play button with rings
  of light, orange and green. *Cue* sends a playing deck back to the top
  and stops it; on a stopped deck it plays for as long as it is held. The
  display shows the BPM, the key, the tempo the pitch fader and the jog
  have given it, the beat of the bar and the track. The waveform sits in
  the player's screen, and the grooves are dark rubber browse buttons, lit
  when loaded.
- **The booth is a turntable, a mixer and a sampler on one stand,** in
  brushed metal with screws, unmirrored in a language read right to left as
  gear is.
  - *The turntable* has a platter with its strobe dots and light, and a
    record labelled with the groove. A tonearm lowers onto it to play and
    lifts off to stop. A long pitch fader runs ±8 %, with its readout. The
    rim of the record can be turned to nudge the tempo by up to 6 % while
    it turns, as a CDJ's jog does; the record itself scratches. The four
    moves are rubber buttons at its foot.
  - *The mixer* has HI, MID and LOW knobs (knurled caps in a lit ring, lit
    from the middle) and the filter. Each stem has a channel with a kill
    button and a twelve-segment meter (green, amber, red; up at once, down
    slowly) beside its fader (`Fader.svelte`: drag, click, arrow keys,
    double-click to rest). Below them is a **Beat FX** unit, as on a club
    mixer: one effect at a time from Echo, Space, Flanger, Crush and Trans
    (the gate). It has its display, a level/depth knob, and an ON button
    that pulses on the beat. The engine's flanger, crush and gate, unused
    until now, are heard here for the first time.
  - *The sampler's* pads are rubber over lights of their own colour. They
    flash when hit and breathe on the beat while they go round. Its bank
    and mode buttons have their LEDs, and *Your voice* has a red REC
    button.
  - Hardware labels (CUE, BPM, HI, BEAT FX, ON) are printed as gear prints
    them in every country. What they do is said in each of the seventeen
    languages, in the buttons' names and hints (`booth.ts` `hw`).
- **Tests:** `e2e/booth.spec.ts` listens at every way out to the speakers
  from outside the page's code. It hears the loop through the reverb at
  full depth with a pad going round, then nothing once the booth is closed
  and nothing once the page is hidden; opened again, the booth plays again.
  A second test plays the gear: cue held and let go, cue on a playing
  deck, the tonearm, the pitch fader to +1.6 % on the display, the rim
  turned a quarter clockwise (the tempo rises, then comes back), a stem
  killed and restored, every beat effect in turn, and Centre.
  - Mutation checks, each made to fail on purpose:
    - silence removed: a tail was heard;
    - the visibility listener removed;
    - the close not folding;
    - a cue that keeps playing;
    - a rim that does nothing.

## The journey, and the trail along a long page (27 October)

- **The journey** (`/journey`, `pages/Journey.svelte`, `journey.ts`) asks
  seven quick questions, any of them skippable:
  - where the DJ is (starting, at home, playing out, working, touring,
    hosting karaoke, running a venue);
  - where they play;
  - their styles (their region's first, then every groove with a loop);
  - what is in their booth;
  - what they play on now;
  - what is next for them;
  - the money question.

  Then it draws the site around the answers:
  - the edition that fits, and why, in a sentence;
  - their styles on the deck, to press and hear;
  - up to six next steps, each a card that leads to the part of the site
    that answers it. A rekordbox DJ is first told that their crates come
    along; a karaoke host gets the karaoke night; a venue gets Auto-Pilot.
    Downloading it is always last.

  The rules are pure functions with their own tests. The answers are kept
  in the browser and in the page's address (`/journey?y=host&e=wedding,…`),
  so a journey can be shared and opens the same in any language; nothing is
  sent anywhere. The bar links it, lit in the accent.
- **The trail** (`Trail.svelte`) slides in under the bar once a page is
  scrolled into:
  - where the visitor is (djmanzo › the page › the part they are reading);
  - the next part's name with a jump to it;
  - a line that fills with how far down they are;
  - dots for the parts;
  - a map of the page's parts, and what DJs ask first: does my controller
    work, do my crates come along, what does it cost, is there a free
    edition, stems, karaoke, plan my journey.

  It is built from the page's own sections (their ids and headings, with
  short names written for the home page's), so a page added later has its
  trail without being listed. Jumps leave room for it
  (`scroll-padding-top`).
- **Seventeen languages** from the first commit: the seven in the page,
  and the ten packs, each with the journey (`packs/*.ts` `journey`).
  `test/journey.test.ts` holds every language to every word, with the
  blanks kept and nothing left in English. The browser tests walk a
  karaoke host through the questions to the Karaoke edition. They play a
  style and stop it, and reopen the link in German. They also follow the
  trail: next, the map, a part, and the ask that leads to the journey.
  - Mutation checks, each made to fail on purpose:
    - the host and the working DJ who sing both given Karaoke;
    - software no longer putting the crates first;
    - a trail stuck on the first part.

## Faces at their own weights, and a page read at a glance (27 October)

- **Type.** Anton (the Urban look) and Rozha One (the South Asian look)
  come in one weight, 400. Headings asked for 600, so the browser thickened
  them itself, smudging their letters together; Anton's tight tracking
  closed them up further. Each look now gives its headings a weight its
  face has (`--display-weight`, `--display-bold`) and its own tracking
  (`--display-track`, `looks.ts`). Headings break into lines of even
  length (`text-wrap: balance`), and paragraphs do not end on a word alone
  (`text-wrap: pretty`).
- **At a glance.** A section's features show their names and how they
  stand, the first one open and each of the others a press away
  (`FactList.svelte`). The karaoke night's four columns read the same way.
  Every word is still in the page. The home page is about 8 % shorter for
  it (23 441 → 21 586 px at 1300 px wide); the trail and the highlights do
  the rest of the jumping.
- **Movement.** A light sweeps across a primary button on hover, as over a
  lit pad. Chips give under a press. A highlight's card lifts and its icon
  turns a little. All of it stays still for whoever asks for less motion.
  The highlights carry the way to the journey beside the way to every
  feature.

## The bar: a wing and an island (31 October)

The owner asked for a bar with an aerodynamic edge instead of a straight
rule, its options apart from its places, and places that are signs of their
own (`SiteBar.svelte`).

- **Two shapes.** The places hang from the top of the window on a wing:
  deepest under the name, thinning toward its end, where it sweeps up to a
  point. The options (sound, look, language, account, download) float on an
  island at the other end, its leading edge swept the same way, as if cut
  from the wing's tail, with a shadow under it. Both are drawn from where
  the bar's parts are (measured on every resize, language and font change)
  and mirrored when the page reads right to left. The visitor's country's
  colours run along the wing's edge, over a hairline in the look's colour;
  a glint runs along it on every new page, and two thin lines of air leave
  its point toward the island.
- **Signs.** Each place has a drawn sign that says what it is and moves a
  little under the pointer (the faders slide, the platters turn, the tag
  swings, the records lift out of the crate, the second bubble answers, the
  pen writes, the route's dashes walk), on a plate of a shape that echoes
  it: a pad with its light, a controller's capsule, a ticket notched and
  edged in dashes, a crate's cut corners, a speech bubble, a notebook's
  page, the journey's dashed pill.
- **Type.** The machine in a panel's engraved capitals (Barlow Semi
  Condensed), the price in a receipt's type (JetBrains Mono), the
  marketplace stencilled like a record crate (Saira Stencil One), the
  community in a rounded hand (Fredoka), the journal written (Caveat), and
  the journey in the visitor's own look. All from Google Fonts under the SIL
  Open Font License, linked rather than bundled, like the site's others.
- **Room.** From 1600 px every place shows its word; from 1800 px the
  journal and the price line join them. Between the folded menu (≤ 1080 px)
  and 1600 px the places are a dock of signs, each word shown under its
  sign, in its type, when the pointer or the keyboard comes to it; the
  journey keeps its words while it can. Folded, the places open as a card
  of plates. A browser test holds every place on the wing before its swept
  end and every option on the island, at seven widths and right to left.

## Right to left, the whole page (31 October)

The owner asked that Hebrew and Arabic use the whole layout, its space and its
separations, as the left-to-right languages do. Every page was laid out in
Hebrew and Arabic at 1440 px and 390 px and looked at beside English.

- **The start side.** A margin, padding, border or alignment that meant
  "the start of the line" was written as left; it is now logical
  (`margin-inline-start`, `padding-inline`, `border-inline-start`,
  `text-align: start`), so it reads the same in English and mirrors in
  Hebrew and Arabic. Menus open from their button's start edge, the FAQ's
  plus and the room kept for it sit at the end of the question, the
  trail's progress fills from the side the page is read from, and the
  assistant waits in the end corner.
- **The hero.** The look's motif and its glow sit opposite the words, at
  the end of the line, so right to left they no longer pile up behind the
  headline while the other half stays empty.
- **Drawings.** SVG text takes the page's direction, so the karaoke
  night's two-deck drawing anchored every label at the wrong edge; it is
  now drawn mirrored, deck 1 on the right. A chevron that only turns down
  and up stays as it is.
- **Type.** Hebrew and Arabic have no monospaced face here; where the
  type is a terminal's (eyebrows, labels, prices) their letters now come
  from a proportional face, and the eyebrows' wide tracking is tightened,
  so a word stays one word.
- **What does not mirror.** Gear: the booth's turntable, mixer and pads,
  and a waveform's time, which runs left to right in every language. The
  booth's sampler choices are words, and read right to left.

The rest of the pages (community, account, comparison, kinds of nights,
people, release notes, wishes, the marketplace) mirror as English lays them
out. What they showed was in the words, where a piece of English sits in a
right-to-left sentence:

- **A file name.** `.djpack`, `.lrc`, `.deb` after a Hebrew or Arabic letter
  read "djpack." with the dot at the wrong end. A left-to-right mark now
  stands before the dot in the texts, and a `<code>` inside a sentence is a
  left-to-right piece of its own.
- **A menu path.** "Settings → From packs → Browse packs…" leading into the
  sentence came out with its dots in front and its arrow pointing away from
  what follows. The path is isolated, left to right as the application's
  menus are, and the arrow into the Hebrew or Arabic points the way it is
  read (`←`).
- **What a visitor writes.** A post title in English showed its question
  mark in front ("?Echo out or cut"). Titles, pack names, reviews and
  names are isolated (`<bdi>`), so each reads in its own direction while
  the row stays right to left; what is typed into a box does the same.
- **The nights on a phone.** Nine flyers one a row were a page of scrolling
  before the night itself, in every language; a phone shows two a row.

`test/packs.test.ts` holds the file names and the menu path to this in both
languages.

## The assistant answers from the facts; the phone's first screen (2 November)

The owner asked for a whole iteration over the site: its usability, its
interactivity, the visitor's path and the assistant. Driven on a desktop and
a phone first, three things stood in the way.

- **A typed question met a list.** With the AI off, unreachable or its day
  spent, words the visitor wrote got "The AI is off" and the eight questions.
  Now they are answered from the facts at once (`askmatch.ts`): each of the
  assistant's own questions has the words people use for it in all
  seventeen languages (as words where words have spaces, anywhere in
  Chinese, Japanese and Thai, and through the particles of Korean, Arabic
  and Hebrew), and the closest one's answer comes with its buttons, under a
  line saying which question it answers and, when the AI was asked, why it
  did not. Words about none of them say so and offer the journey's seven
  questions. With the AI off, the server is never asked.
- **The questions follow the visitor.** Those offered first are the ones
  nearest the page or the home page's section in view: the editions and the
  price on the pricing page, the controller in the hardware, karaoke at
  karaoke. "Which edition fits me?" now also offers the journey.
- **An answer is read from its start.** Once answered, the conversation
  scrolls to the visitor's question rather than past the answer to its
  buttons. The header no longer wraps in the longer languages.
- **The phone's first screen.** The welcome ran to eleven lines on a phone,
  pushing the Download key to the bottom edge. It is folded to four, with
  "More" (in every language) to unfold it, and the key now sits in the first
  screen. The small print over the hero's photograph has a shade behind it.

Each is covered in a real browser (`e2e/v4.spec.ts`), and fails when its
code is broken: the local answer (the server is asked), the ranking (the
first question offered on pricing is the wrong one), the fold (the welcome
does not unfold). The matcher has its own cases in seventeen languages, and
words about nothing claim nothing.

## Every feature on a phone; the assistant a key away (2 November, second pass)

- **A filter a thumb can press.** On a phone the features page's status
  filter (all, ships, partly built, planned) wrapped onto its own row and its
  buttons shrank to 28 pixels; they are 40 now, share the row, and each says
  how many it holds.
- **A search that finds nothing has a way out.** It offers to clear the
  filters, or to ask the assistant: the words are handed over (`asking.ts`),
  the assistant opens with them asked, and answers from the AI or the facts.
  Any page can hand words over the same way.
- **"?" opens the assistant** from anywhere but a field being typed in
  (`aria-keyshortcuts`, and said in the key's title).
- **On a phone the assistant steps aside** after one of its buttons takes the
  visitor somewhere, so they see the place rather than the panel over it.

Each is checked in a real browser and fails when broken: the buttons at 28
pixels, a hand-off nobody listens to, a shortcut on another key, a panel
that stays over the page.

Read right to left (Hebrew, on a phone), everything mirrors; the visitor's
own words inside a phrase are isolated (`<bdi>`), so a Latin search in a
Hebrew button keeps its quotes around it.

## Ready for Suno's loops and sounds (1 November)

The owner is remaking the deck's loops and the booth's sounds with Suno, and
asked for them, with the new genres' and occasions' names and descriptions,
on the site. Suno's files are not here yet; everything they need is, so one
command puts them in place (`tools/suno/import.sh <folder>`).

- **Six more genres.** Tech house, drift phonk, samba, kizomba, dangdut and
  halay (`lib/genres.ts`, `tools/loops/jobs.json`), each a special of its
  look: tech house in Europe's (in place of lounge, which the studio look
  keeps among its own), samba in Latin America's (in place of soca, which
  Trinidad and Barbados still hear first), phonk in North America's, kizomba
  in Africa's, dangdut in Asia's, halay in the Middle East's, and Turkey's
  own first. A look offers a genre only once its loop is made, so they
  appear with their music.
- **The credit follows the loop.** Each loop's entry may name its maker
  (`make_loops.py` writes `maker` when run with `MAKER=Suno`); the line under
  the deck says Suno for those, ACE-Step for the loops made before, in all
  seventeen languages (`{maker}`). The two loops whose keys are written with
  flats (R&B, electro swing) had no Camelot code; the table now knows flats.
- **Recorded sounds in the booth.** A sound listed in
  `src/v4/booth/sampler.json` plays its recording from `/v4/sampler/`
  (AAC, or Opus where AAC does not play), fetched when its bank is shown;
  until it is decoded, the sound made in the browser plays. Seven occasions
  join the booth (birthday, New Year's Eve, carnival, stadium night, karaoke
  night, Halloween, Lunar New Year), with thirty new pads named in every
  language; an occasion is offered once all eight pads can play
  (`bankReady`), so they appear when their recordings are in.
- **The site's own small sounds** (needle, scratch, click, rewind, riser,
  microphone tap, cheer) play their `ui-…` recordings too, quietly, once
  fetched; the ones made in the browser until then.
- **Words that hold for both makers.** The deck's lead said its track was
  made "with an open music model"; Suno is not one, so it now says "with a
  music model", in all seventeen languages, and the credit names which.
- **Pad names fit their pad.** A name is set so its longest word, or the part
  of one between hyphens, fits the pad on one line (container units); the
  three longest compounds carry soft hyphens (Hochzeits-glocken). German's
  new midnight pad is "Glocken um zwölf".
- **The import** cuts the medleys and the effects songs, takes each loop
  apart with Demucs and loops it, writes the sampler list from the files
  actually served, and says what is on the site. A master cut again keeps
  its separation only if its bytes are unchanged, so a song made again is
  never parted from the old one. Run on stand-in songs in a copy of the
  site, it made the three loops of the last medley (tempo found at 170, 174
  and 180 BPM, as asked), credited to Suno, and placed and listed 89 sounds;
  that run found two faults in the script itself, fixed before this commit.
  With those files in a build, the booth offered the seven occasions and
  fetched their recordings, and the deck credited Suno for a Suno loop and
  ACE-Step for the others. Nothing here can say how Suno's music sounds.

## The Download key, solid; and "have fun" after a download (1 November)

The owner saw the Download menu as a veil over the deck. It was not the
menu: the hero's words drift up and fade as the page scrolls, and the
Download row was one of them, so a little way down the key and the menu it
opened were partly see-through. The words now fade in wrappers of their own
(`data-hero-fade`); the Download row moves with them and stays solid, and
the key is lifted off the photograph by a shadow.

After a file is asked for, a card floats at the foot of the page
(`src/v4/Enjoy.svelte`): "Have fun, enjoy!", any edition free for 7 days,
the Hobbyist edition free for ever, the features beyond it locked after the
trial until a licence is bought, where in djmanzo to start the trial, and a
link to the editions. It goes after 20 seconds unless the pointer or the
keyboard is on it, or with × or Escape; on a phone it sits above the
assistant's key. Its words are in all seventeen languages. The trial is
worded as the catalogue has it: any edition, seven days, once per account.

The split key's corners were physical, so in Hebrew and Arabic its square
corners were on the outside; they are logical now, as are the assistant's
speech bubbles' tails.

## The site's own pages in every language (31 October)

The imprint, the terms, the community rules and the privacy notice were in
English whatever language the site was read in. They are now in all
seventeen (`shared/legalwords.ts`), written by the Worker for the address's
`?lang=` as the home and features pages are.

- **English applies.** `shared/legal.ts` stays the text that applies; every
  translation says so first, linking the English page. The rules' trust
  levels use Talkback's own words for them.
- **The language kept.** The footer's links, the links inside the pages and
  the frame's carry `?lang=`; a page in Hebrew or Arabic is `<html
  dir="rtl">` from the Worker. Choosing another language on one of these
  pages loads it in that language; a language kept from an earlier visit
  does the same on arrival. Each language's version has its own address,
  with the others beside it for search engines and in the sitemap.
- **A rebuild kept its words.** The page is built again when the language
  changes, and a language that comes as a pack changes it once its words
  arrive: the second build found the Worker's words already taken and said
  the page could not be found. The words are kept and handed to the new
  build (`src/v4/pages/Read.svelte`).
- **What the privacy notice said about the browser.** It still described the
  retired Signal Path (a rough location kept in the browser, a *Forget me*
  button). It now says what the site keeps there: the language, the look and
  whether its sounds are on; and that a sample recorded with the booth's
  microphone stays in the page and is never sent.

## A lifetime licence for every edition (31 October)

The owner asked for a lifetime licence, then for it on every edition, at
twice the price of buying once (`shared/catalog.ts`: `LIFETIME_FACTOR`).

- **What it is.** Buying once covers the major version it was bought in
  (`Licence.major`); a lifetime licence is paid once too and covers every
  version for ever, new major versions included (`coversMajor`). It is a
  plan of its own, `lifetime`, beside buy once, monthly and yearly, for every
  edition and for Custom's modules; the Hobbyist edition stays free.
- **Price.** Twice the buy-once list price, then the visitor's band and the
  student price as for buying once. Bought once first, the same edition for
  a lifetime costs the difference; a lifetime licence counts towards a
  bigger lifetime licence, and is never traded for one that covers a single
  major version.
- **Paid once.** Everything that holds for buying once holds for it
  (`paidOnce`): a Stripe payment rather than a subscription, the one-off
  ways to pay, a licence with no end, a gift allowed. djmanzo's licence
  line carries it as owned, with no date, exactly as it carries buying once,
  so the application needs no change.
- **Words.** The plan, its price line and what it adds are in all seventeen
  languages on the pricing and account pages, and in the seven languages the
  e-mails are written in; the crew can grant one, and a voucher can carry one.

## Prices and the comparisons found by search; djmanzo beside VirtualDJ; a phone's Download key (4 December)

A conversion review found the two pages with the most intent to buy were
invisible to search: `/pricing` and `/compare` were not in `pageFor`
(`worker/seo.ts`) nor in `run_worker_first`, so they were served the bare
`index.html` with the home page's title, no words and no canonical, and
neither was in the sitemap.

- **Rendered for search:** `/pricing` (every edition's list price in words,
  once, for life, a month, a year; an `Offer` for each), `/compare` and
  `/compare/virtualdj`, in the seven languages the page carries (the packed
  ones read English there). All three are in the sitemap with their
  alternates, and the home page's words link to them. Only the English
  VirtualDJ title says "a VirtualDJ alternative for Windows, macOS and Linux",
  the words people search with.
- **The table's facts in one place**, `shared/rivals.ts`, read by the page
  and the Worker alike. Two rows were added: *Price to own it all*, from the
  catalogue's own references (`MARKET`) and djmanzo's price list, and *A
  free edition*. VirtualDJ's one-time licence (Pro Infinity, $299) is a
  lifetime one, so it is set beside djmanzo Full's lifetime price ($298),
  not its once price ($149): the two are about the same. "Half the usual"
  holds against buying once, for this major version, only.
- **`/compare/virtualdj`:** the same page with two columns and VirtualDJ's
  corner, its heading the existing "djmanzo vs {name}", and a way back to
  every comparison. The hero links to it ("Coming from VirtualDJ? →", the
  journey's own words).
- **A phone's Download key:** a phone was given "Download for macOS · Apple
  silicon", a file it cannot run. It now says "Get it on your computer" and
  shares or copies the link to the downloads; the note under it is the
  phone's. Choosing a system in the menu still offers its files.
- **The floating keys stand aside** on a phone while the hero's Download row
  is in the strip at the foot of the screen where they float
  (`data-cta-in-view`), and come back once it is scrolled past.
- `index.html`'s fallback `og:title` and `<noscript>` said "macOS and Linux";
  they say Windows too.

Proven: four `seo.test.ts` cases (two mutants caught: the pricing route
removed, VirtualDJ's lifetime price read as a once price) and two browser
journeys (one mutant caught: the phone not recognised). Screenshots of the
hero on an iPhone 13 and of both comparison pages on desktop and phone were
looked at. Not proven: how a real phone's share sheet behaves.

## Phones share djmanzo; the features of v0.60 to v0.73 (December 2026)

**What.** On a phone (where djmanzo cannot run) the hero's Download key and the
bar's download key show a share symbol and open the system's share sheet
(`src/v4/share.ts`, `shareNatively`) with a message in the visitor's language
(`share.text`, all 17 languages): what djmanzo is, a joke for the neighbours, a
good night wished, and that every edition is free for 7 days before a licence
(or Hobbyist, free for ever). The link lands on `/#download`. Where there is no
share sheet, or from the key's arrow, a menu lists WhatsApp first, then
Telegram, X, Facebook, Threads, Bluesky, Reddit, LinkedIn and e-mail, a copy
key, and the systems and files below. New facts in `shared/facts.ts` (checked
against app 31bfc6c): gain and auto-gain, the rescue loop, "Show me where" and
"Watch me", karaoke video, a venue's catalogue; the curriculum (41 lessons) and
the know-how count (89) moved. The `app` submodule is pinned at 31bfc6c.

**Why.** The owner asked for the phone's Download key to share rather than
download, to every major network and WhatsApp, in the visitor's language.

**Proven.** `test/share.test.ts` (every address carries the link, and the
message where the network takes one); e2e: the share sheet gets the German
message and the `/#download` link; without a sheet the menu lists 9 networks,
WhatsApp first, its address carrying the message. Both were broken on purpose
and failed. Screenshots on an iPhone 13 in English and German.

**Not proven.** A real phone's share sheet, and what each network's composer
does with the text (Facebook and LinkedIn take the link only).

## AI writers: eleven providers, and drafts compared (12 December)

**What.** Every AI the site can write with is one entry in
`worker/writers.ts`, and everything that drafts or picks a writer reads that
table: the letters and answers (`worker/outreach.ts`), the writer picker,
the *AI writers* list in Backstage, `/api/admin/outreach/writers`, and the
site's own AI (`AI_PROVIDER`). Three have their own way in: Claude (the
Anthropic SDK), OpenRouter's free models tried in turn, and Workers AI. The
other eight (Google Gemini, Groq, Cerebras, Mistral, OpenAI, DeepSeek, xAI,
Together) speak the same OpenAI-compatible `/chat/completions` and are
called with plain `fetch`, the key as a Bearer, JSON mode where the
provider takes it (a 400 is tried once more without it).

- **Keys and models in Backstage** (Outreach → *AI writers*): one row per
  writer with whether its key is set and where from (here, sealed like the
  payment keys, or a Worker secret; only its end shown), a field to paste
  or replace it, *Check the key*, the model, and the free tier where there
  is one (OpenRouter's free models, Gemini, Groq, Cerebras, Mistral,
  Workers AI). A key is checked against the shapes its provider issues
  before it is kept (OpenAI's `sk-proj-` keys, Groq's `gsk_`, Gemini's
  `AIza…`), so a key pasted into the wrong row is refused.
- **No model id is trusted alone.** Providers retire models every few
  months. A writer uses the model picked or typed for that letter, else the
  one set in Backstage, else the first of a short preference list that the
  provider's own list (`GET {base}/models` with the key, kept six hours in
  KV per key) still has, else the first chat model listed. *Check the key*
  reads that list afresh: a list comes back only to a key the provider
  takes, so it is also the answer to "does this key work".
- **Refusals in words.** 401 or 403 (and Google's 400 about the key): *key
  refused*, with where to make one. 429: *busy, try another writer*. 402,
  or OpenAI's `insufficient_quota`: *no credit left*. 404 or an unknown
  model: *no such model*. 5xx: *down just now*.
- **Compared side by side.** `POST /api/admin/outreach/compare` asks up to
  four writers at once (`Promise.allSettled`) for a letter or for an
  answer to a reply. Backstage lays the drafts out with the writer, the
  model and the seconds taken, and *Use this* fills the form. A writer
  that failed stays on the table with its reason. The fetches are bounded
  for the Workers Free plan's 50 a request: a compatible writer makes at
  most three (its list, the answer, the answer without JSON mode), and in
  a comparison OpenRouter tries three of its free models, not five.
- **Every draft kept** (migration 0007, `outreach_draft`): kind, writer,
  model, what was asked (about, tone), the text, the time taken, the error
  if it failed, and whether it was chosen. A campaign's `writer` is now set
  by the server from the draft the crew chose, by its id, never from a
  string the browser sends; the writer of a sent answer is kept in
  `outreach_reply.answer_writer`. Both are for the per-writer statistics.
- **The site's AI can be any writer.** The guide, the blog drafts, the
  first read of new posts and the reading of Insights used to ask Workers
  AI whenever the provider was not Claude, so choosing OpenRouter reached
  only the letters. They now ask through `siteJson`, which calls Workers AI
  exactly as before and reaches the chosen provider otherwise. Until that
  provider's key is set, the site stays on Workers AI.

**Why.** The owner asked to improve the campaign section and bring other
AIs into it.

**Proven.** `test/writers.test.ts` stands in for each provider's API by
exact address: the request each is sent (address, Bearer key, model,
messages, answer cap, JSON mode), the model chosen from a listed set and a
typed id taken as it is, the refusals in words, the second try without JSON
mode, the key formats accepted and refused, the *AI writers* rows, a
comparison with one writer failing, drafts kept and marked chosen, the
campaign's writer taken from the kept draft, and the site's AI reaching the
chosen provider. The guide, blog and moderation tests pass unchanged on
Claude and Workers AI. Mutants of the request builder, the chosen-draft
writer, the answer writer, the error words and the bounds each failed a
test. In the browser (`e2e/v4.spec.ts`): the picker offers all eleven, the
*AI writers* list shows each row, a wrong-shaped key is refused, a check
without a key says so, and a comparison shows a server refusal beside a
draft that *Use this* takes into the letter.

**Not proven.** No provider was called with a real key here: whether each
one's list and answers still have the shapes the tests stand in for,
and whether the preference lists still name models they serve, is known
only once a key is checked in Backstage.

## Backstage for a list, and not there for anyone else (12 December)

**What.** Backstage opens only for the accounts on a list, and to anyone
else it is not there.

- **The list** (`isCrew` in `worker/auth.ts`). Its floor is the owner: the
  GitHub account in `ADMIN_GITHUB_IDS` and an account whose confirmed
  address hashes to one in `ADMIN_EMAIL_HASHES`. Both values are also
  written in the code (`OWNER_GITHUB_ID`, `OWNER_EMAIL_HASH`) and used
  whenever the variable names none, so a variable removed, emptied or
  mistyped falls back to the owner, not to nobody. Above the floor: the
  `ADMIN_EMAILS` secret, honoured as set; and a list the crew edits in
  Backstage → *🚪 Who may open it*, kept as plain JSON in KV
  (`config:backstage`, `{emails, at, by}`). That list is not sealed, so no
  rotated secret can make it unreadable, and it is read on every request
  with no copy in the isolate, so an address taken off is out with its next
  request (KV may take up to a minute to carry it elsewhere). Anything
  unreadable there is an empty list; the floor still holds. Only
  `user.email` counts, which is set only from an address a provider
  confirmed; `user.contact`, typed by the person, never does.
- **Every refusal is a path that does not exist.** `adminRequired` answers
  404 `{"error":"No such thing."}`, the same status, body and headers as an
  unknown `/api/` path (`NOTHING`, shared with `worker/index.ts`). Before,
  the 403 told anyone which of the crew's calls existed (64 of them once
  the writers' and statistics' calls came in). A path part that
  is not valid percent-encoding no longer throws before its route runs, so
  it too answers as nothing. `/backstage` is the ordinary 404 page for
  everyone (`seo.ts`: no-store, noindex, nothing of anyone's own in it), and
  `/admin` no longer redirects: it is an unknown address. `/api/me` tells a
  stranger only `admin: false, crew: false`.
- **The browser** (`App.svelte`) shows Backstage only to a session that is
  `admin`, or `crew` (on the list) and still owing the password; anyone else
  sees "Not here". `Backstage.svelte` is fetched with `import()` the first
  time it is shown, so the main bundle holds none of its words (checked on
  the built files: "Crew password" and "Who may open Backstage" are only in
  `Backstage-*.js`). The password field is shown only to a listed account
  that still has to give it. The account page's link was already only for
  the list.
- **The crew's password is only a second key.** `POST /api/auth/owner` from
  a browser signed in with a listed account takes the password (or the
  token) and opens Backstage there for 12 hours, keeping the account; a
  wrong one is told so, since that account knows Backstage exists. From
  anyone else only `ADMIN_TOKEN` is taken; the password, right or wrong, is
  answered as a path that does not exist. The ten-tries limiter is kept.
- **`ADMIN_TOKEN` is the key under the doormat.** As a bearer, or given at
  `/api/auth/owner`, which signs in as the shared "Owner" account on a
  session marked `by: "token"`. `isAdmin` trusts the "Owner" account only on
  such a session, so an "Owner" session the password made before today
  opens nothing; the session keeps a mark of the token that opened it, so
  changing or removing `ADMIN_TOKEN` closes every one. SETUP.md says how to give the token from a browser, since
  Backstage offers no field for it to anyone off the list.
- **Who may open it, in Backstage** (`GET`/`PUT /api/admin/backstage`, both
  behind the guard). It shows the owner in words that do not give the
  address away ("The owner's GitHub account and address, always"), the
  `ADMIN_EMAILS` entries marked as set on the Worker, and the editable
  list. Addresses are checked and lower-cased, at most fifty, and nobody
  takes their own address off (someone else on the list can).
- **Insights counts no Backstage.** The page's beacon sends nothing while
  on `/backstage`, the Worker drops such events from older pages
  (`shared/uncounted.ts`, read by both), and migration 0008 deletes what was
  counted before.
- **What former crew lose.** The crew's powers outside Backstage follow the
  same guard: marking the answer on anyone's Talkback post, promoting a post
  and seeing unlisted Outboard items. An account that is not on the list,
  including one that was crew through the password, loses them. The
  moderation notices' words ("From the crew") are public wording and stay.

**Why.** The owner asked to "hide the backstage from all users but specific
ones (default: the owner's address)". Before, anyone could see Backstage's
door, try the password at it, and tell the crew's calls from missing ones by
their 403; the password alone signed anyone in.

**Proven.** `test/crew.test.ts`: every route whose handler asks
`needAdmin`, read from `worker/index.ts` so a new one is held to it too,
answers a signed-in stranger, a wrong token and nobody exactly as
`/api/not-a-thing-at-all` (status, body and every header); `/backstage` is
the same 404 for the owner and a stranger, never cached, and `/admin` the
same as any unknown address; `/api/me` says no more; the code's floor equals
`wrangler.jsonc`'s values and survives unset, empty and mistyped variables,
an emptied list and an unreadable one; a KV address gets in and is out with
its next request once taken off; addresses are checked, capped and not
self-removable; the token's "Owner" session works and an unmarked one does
not; the password alone gets the unknown-route answer
(`test/gift.test.ts`). `test/insights.test.ts`: a mixed batch keeps only
the pages outside Backstage, and the page's beacon sends none of it. In the
browser (`e2e/v4.spec.ts`): a signed-in stranger and nobody see "Not here",
no Backstage, no password field and no link to it; the token opens it; an
address is added in capitals, shown lower-cased, and taken off. Breaking the
floor constant, the 404 answer, the token mark, the KV read and each Insights
filter fails them.

**Not proven.** The live site: whether `ADMIN_EMAILS` holds anyone the
owner no longer wants in is unknown (its entries are kept and shown in
Backstage, where the owner can see them).

## Statistics and campaigns, read further (13 December)

**What.** Insights, a money view beside it, and the Outreach panel now say
more, read only from what the site already keeps. Nothing new is collected
from visitors.

- **Insights against the period before** (`worker/insights.ts`). Up to 45
  days (`COMPARE_DAYS`), every headline figure is set beside the same span
  just before: visits, pages seen, the share that saw one page, pages a
  visit, paid orders and money per currency. A 90-day period has nothing
  whole before it, because rows are kept 90 days, and the page says so.
  Bounce and pages a visit are now counted in SQL over the whole period
  (they came from at most 40000 page views); the routes, entries and exits
  are still walked from the first `WALKED` views, and the page says when
  that cap was reached.
- **When and from where.** Visits by weekday (Monday first) and hour, in
  UTC and labelled so; the five sites people came from most and the five
  commonest countries day by day; and, for each search box, how often a
  search found nothing, taken only of the searches whose box said how
  many it found.
- **The funnel counts a visit once a step.** It added up the visits of
  every button with a step's prefix, so a visit that pressed two download
  buttons counted twice; each step is now one `COUNT(DISTINCT visit)`.
  PayPal's checkout already sends `checkout:paypal`, so every way to pay is
  in the checkout step. Paid orders stand beside the steps, not through
  them: no visit is tied to an order, by design.
- **Money and licences** (`worker/sales.ts`, under Insights, same period):
  money a day per currency (one chart a currency, never a total across
  them), paid orders by edition, plan and way of paying, refunds, trials a
  day and by edition, how trials turned into purchases within 7, 14 and 30
  days by the trial's edition, how each campaign's promo codes and
  vouchers were taken, passed on and withdrawn, and the licences that
  stand, rehearsals left out. A trial counts for a window only once it is
  that old; a purchase counts when the same account paid after the trial
  began and within the window, not in test mode. All of it comes from KV
  listings' metadata, a few listings and no single reads, each with the
  overview's cap (orders 10000, promo codes 10000, vouchers 20000, licences
  10000), and the page says which cap was hit.
- **Test payments, from now on.** What KV lists beside an order
  (`orderMeta` in `worker/store.ts`) now carries `x` for a payment made in
  a provider's test mode and `pa` for when it was paid. `paidFor` leaves
  `x` out, so the overview, Insights and the money view no longer count a
  rehearsal's money. Orders written before 12 December carry neither: an
  older test payment still counts as paid, and telling it apart means
  reading each order's body. An order counts on the day it was paid where
  that is known, else on the day it was placed.
- **How each campaign did** (`worker/campaigns.ts`,
  `GET /api/admin/outreach/insight`): contacts, sent, failed, the people
  who wrote back (each address once), the replies answered, the codes
  taken, and the paid orders made with its discount codes with their money
  per currency; the reply rate, the median time from a person's letter to
  their first reply, the answer rate and the median time to an answer,
  letters sent a day, failures grouped by reason, and replies by the
  recipients' domain. People who wrote in without being written to are
  counted apart. "Sent" means Resend took the letter: there is no delivery
  or open receipt. A reply belongs to the newest campaign its address was
  sent, and only the last answer to a reply is kept. Following a discount
  code to its orders reads the voucher's record, at most `RECORDS_READ`
  (40) a request, for the Workers Free plan's 50 subrequests.
- **The writers side by side:** each writer's campaigns, letters sent,
  reply rate and the share of its gifts taken, and from `outreach_draft`
  the drafts it offered, how many were chosen, the average seconds of a
  draft that came back, and how many failed. Outreach keeps Unix seconds;
  drafts, vouchers and orders keep milliseconds; every span shown is in
  seconds.
- **The AI's reading of Insights** asks through `siteJson`, the same way
  as the guide: whichever writer `AI_PROVIDER` names, with that writer's
  model setting, else Workers AI. It is given the shop's numbers beside the
  visits (money per currency, paid orders by edition, plan and way of
  paying, refunds, trials and how they turned into purchases, and each
  campaign's reply, answer and take rates and money), told never to add
  currencies and that a visit cannot be tied to an order, and the page
  says which writer read them.
- **Charts** (`src/v4/backstage/`): inline SVG, as the visits chart was, in
  the look's own colours; lines in a fixed order of colours that stay apart
  for colour-blind eyes, each named in the legend with its total. Each has
  a title and an aria label, says its numbers on hover, and has its
  numbers in a table under it. Nothing is wider than a phone's screen; wide
  tables scroll inside themselves.
- **The privacy notice** (`shared/legal.ts`, every language) named the
  country, language and kind of device kept beside a visit, but not the
  look the site was showing or the name of the site a link came from, both
  of which have been kept since Insights began. It names them now.

**Why.** The owner asked for informative and useful features in the
statistics and campaign sections, for more insight.

**Proven.** `test/insights.test.ts` writes rows straight into D1 at known
times and checks the deltas, the heat buckets, the series, the zero-result
rates and the funnel (summed visits, Sunday-first weekdays, the placing
date, a repeated page counted as two steps and a 90-day comparison each
fail it). `test/sales.test.ts` seeds KV with known orders, codes, vouchers
and licences: days, currencies kept apart, the splits, test and refund
counts, the conversion windows per edition, the codes and vouchers per
campaign and the caps (a window a day wider or six hours narrower, its end
left out, the age rule dropped, a purchase before the trial counted, test
payments counted and currencies added each fail it). `test/campaigns.test.ts`
seeds every campaign figure and the per-writer table (the median of an even
count, the mean or an unsorted list for the median, the last reply for the
first, a reply joined to any letter of its campaign, milliseconds given as
seconds, unpaid orders counted as money and the reply rate counted in
messages each fail it). `test/dodo.test.ts` checks the test mark and that
the overview counts nothing for it. `test/writers.test.ts` has the reading
arrive from Groq with the money, trial and campaign figures in its request.
`test/seo.test.ts` reads the columns Insights writes and checks the notice
names each one (the old wording fails on the look). In the browser
(`e2e/v4.spec.ts`), Insights shows the week before, the heat map, the
sources chart and the money view, says a 90-day period has nothing to
compare with, and has nothing wider than a 390-pixel screen (a heat map
made too wide fails it); Outreach shows a new campaign's way from its list
and the writers' table.

**Not proven.** The figures were seen with stand-in rows on the local test
site, not the live one's data. An order paid in test mode before 12
December is still counted as paid. Whether the AI's reading of the money is
useful depends on the writer, and none was called with a real key here.

## Statistics made easier to read (14 December)

**What.** Backstage's Insights panel is rebuilt for reading at a glance,
from the same rows as before; nothing new is collected from visitors.

- **The days, chosen and kept.** 7, 30 or 90 days, this month, or two
  dates of the crew's own (`src/v4/backstage/range.ts`), with a switch to
  set them beside the period before. The choice goes into the address
  (`?panel=insights&range=30d`), so a link opens the same view, and into
  the browser's storage for the next visit. A preset ends today, counted
  so far, and the span before it is cut at the same time of day; hours
  and weekdays are in the crew's own time zone, days stay UTC days.
- **Five tiles first** (`Kpi.svelte`, `takeaways.ts`): visits, pressed
  download, trials started, paid orders and gifts taken, each with how it
  moved (an arrow that is never the only sign of it, and words for a
  screen reader), what it was, and a small line of it day by day. Under
  ten before, a change is said in numbers (+3), not as a percentage.
- **What stands out**: up to four plain sentences read from the numbers
  (a change in visits and the source behind it, the source whose visits
  press download most, a search that found nothing, money, trials, a
  campaign, a page most visits leave from). With fewer than 20 visits it
  says there is too little to tell, rather than reading noise. "Most of
  it from" a site is said only when that site made more than half the
  change; otherwise, for a rise, "the biggest rise was …", and for a fall
  no site is named (a site not listed may have fallen further). A site
  that sent fewer than three the period before (the Worker says only
  that) counts as having risen by at least its visits less two; "Other"
  is never named. A share of fewer than 20 visits is said as a
  count ("6 of 15"). The AI's second opinion is still a button.
- **Sections that fold** (Traffic, Where they come from, What they do,
  Money and licences, Campaigns, Community, How this is counted), all open
  on a wide screen, Traffic alone on a phone, each remembered as left.
- **Every chart is one Tab stop** (`Columns.svelte`): the arrow keys, Home
  and End read it a column at a time in a tooltip, said aloud to a screen
  reader too, Escape lets go; each
  has "Show as table" and a CSV (`CsvButton.svelte`, named
  `djmanzo-insights-<what>-<from>-<to>.csv`, every cell quoted and never
  read as a formula). Columns are at most 24 px with a rounded top; the
  period before is a 2 px step line; days before visits were first
  recorded are hatched, not drawn as zeros.
- **On a phone** a table reads as a list: each source, page, promo code
  campaign or voucher campaign on a line of its own, then every figure
  with its name, so no column hides behind a sideways scroll. Tiles side
  by side keep their figures level.
- **Where they come from** says "Direct or unknown" for visits that named
  no site, lists the sources with the most visits first, and folds every
  site, country, language, device, look, page, search, question and press
  that fewer than 3 visits made into "Other", or leaves it out when even
  that is under 3. A download count of one or two inside a source is said
  as "under 3".
- **Honest comparisons** (`coverage` in `worker/insights.ts`). Visits are
  set beside the period before only when it was recorded throughout; when
  it was partly recorded (a week of it at least), a day at a time; with
  less, not at all, and the line under the tiles says which. Shop figures
  are kept for good and are always compared in full.
- **Far fewer reads.** One pass over the visits (`CUBE`: a row per visit,
  then every dimension from it) replaces eleven queries; with the pages,
  the words, Outboard and Talkback, the latest campaigns and the delete of
  rows past 90 days, a load is 7 D1 statements instead of 16. Migration
  `0009_hits_kind_day.sql` adds an index on `hits (kind, day)`, and
  `0010_community_by_date.sql` indexes when posts, comments, packs,
  ratings and pack downloads were made, so Outboard and Talkback are read
  for the days asked for, not whole. **Both are applied before the Worker
  is deployed.**
- **The overview** shows what waits for the crew (unread replies, packs
  waiting, open reports) as links to their panels, and one line of all-time
  figures, instead of eight tiles. The player, its key and the assistant
  are not drawn over Backstage.
- **No locale sorting on the server.** The first `localeCompare` in a fresh
  Worker set up a collator for about 5 ms of CPU; names on the Insights
  and money paths are ordered by code point, and a test keeps
  `localeCompare`, `Intl` and `toLocale*String` off both files.

No new dependency: every chart is hand-built SVG in the look's own colours.

**Why.** The owner asked (14 December) to make the statistics "more usable
and useful and beautiful", for "ease of use and insight".

**Cost**, measured on the local test site with the same seeded data (about
4,000 visit rows over 35 days, 9 orders, 694 promo codes; a measuring
wrapper counting D1 statements and the rows D1 reports reading, and KV
calls), before (5335143) and after:

| Load | D1 statements | Rows read | KV lists / gets |
| --- | --- | --- | --- |
| Insights, 7 days | 16 → 7 | 42,979 → 10,566 to 10,600 | 4 / 5 → 4 / 5 |
| Insights, 30 days | 16 → 7 | 102,491 → 21,950 | 4 / 5 → 4 / 5 |
| Insights, 90 days | 16 → 7 | 110,683 → 22,674 | 4 / 5 → 4 / 5 |
| Overview | 0 → 1 | 0 → 4 | 8 / 5 → 8 / 5 |

The index alone takes the old queries' 30 days from 102,491 to 77,749
rows; the rest is the single pass. (Seven days reads a few more rows later
in the day: the period before is cut at the same time of day.) The answer
itself is smaller too: 11.8, 16.3 and 23.3 KB before, 8.1, 12.3 and 20.2 KB
after. At the live site's size (about 4,600 visit rows over 35 days) a
load reads about as many rows as here, so the free plan's five million a
day is some two hundred loads, not fifty. JavaScript time of one load (report,
ideas and money, SQLite's own time left out, plain Node, 25 runs): warm,
a median 0.7 ms for 7, 30 or 90 days, against 0.8 to 1.0, 1.3 to 1.5 and
1.8 to 2.1 ms before; a cold first load in a fresh process, a median of
4.5 ms over 15 processes against 6.3 ms before.

**Proven.** `test/insights.test.ts` writes visits straight into D1 at
known times: the periods and their edges (a preset ending today, this
month beside the same days of the month before, custom dates either way
round, the 45-day limit), coverage (whole, a day at a time from a week,
none), the same-time-of-day cut, folding under three, entry and exit by
time then by the order sent, weekdays and hours in the crew's time, the
sources' order, Outboard and Talkback in both periods, the campaigns, at
most seven statements for every kind of period, and no locale sorting.
Each was broken once to see it fail (among them: the time-of-day cut
dropped, three lowered to two, the source order removed, an extra query,
`localeCompare` put back). `src/v4/backstage/*.test.ts` covers the words
for a change, the tiles, the takeaways, the range in the address and in
storage, and the names. In the browser, `e2e/stats.spec.ts` opens the
statistics as the crew, picks seven days, checks the visits tile against
the server's own answer, reads the daily chart with the keyboard, opens it
as a table, saves its CSV and reads it, finds "Direct or unknown", finds
no player, key or assistant over the page, and on a 375-pixel phone opens
every section at once and checks nothing is wider than the screen (a
one-way `open` binding, which closed all but one section, fails it) and
that nothing inside the statistics scrolls sideways, with a promo code
under a long campaign name to fit (the codes table put back as a plain
table fails it).

**Not proven.** The figures were seen with stand-in rows on the local test
site, not the live data. CPU was measured in Node on this machine, not in
a Worker; Cloudflare's own CPU figures for the deployed Worker are the
real test. The site has one colour scheme, dark, in nine looks, so there
is no light version to look at. A visit is still one browser's day, so
"visits" are not people.

### Read again, to prove it wrong (14 December)

The redesign was then reviewed by someone trying to break it: every figure
recomputed by SQL against the API and the page (visits, download, pricing,
pages, sources, hours, weekdays, days, the cut before, money now and
before, test payments, refunds, ways, conversion) for 7 and 30 days, this
month, a 25-day span compared a day at a time and a custom range at
UTC−5; every `/api/admin/*` route behind `needAdmin`; the page driven at
375 and 1400 pixels with the seeded site, an empty one, and a site of ten
million visits with long referrers. What it found, each fixed with a test
that failed before the fix and fails again when the fix is taken out:

- **A fall blamed on a site.** "Visits fell 30%, most of it from X" named
  the biggest fall among the sites listed, though one under three, not
  listed, could have fallen further; and "most of it" needed only half.
  Now more than half, and a fall names no site (`takeaways.ts`).
- **A home-page section of one or two visits left the Worker.** A
  section's name comes from the visitor's browser; one reached by fewer
  than three visits is no longer sent (`worker/insights.ts`).
- **Campaign cards.** "Codes used" was always 0 (a promo code carries a
  free-text campaign, never an outreach one), and a 20% campaign's
  vouchers were called gifts. The card now counts its own vouchers taken
  and says "gifts" or "discount codes" by the campaign's percent.
- **Figures that break.** A tile of 9,481,440 visits broke over two lines
  on a phone ("9,481,44" / "0"); tiles, "was" and the community tiles now
  read 9.5M, 12.9K. The y axis is as wide as its longest label, so "3M" or
  "20.000 €" no longer runs off a chart's left edge. A rise from under ten
  to millions reads "+2.8M" on its tile, in full for a screen reader. The
  pages table's "came in" was the only count without thousands marks.
- **Words.** "1 for every 0 downloads" when trials outnumber downloads
  (now "3 trials for 1 download"); "3 of 12 of visits"; "3 · 3 of 12";
  five "— not comparable" when the comparison is switched off (now
  nothing); "1 licences stand".
- **Money a day's CSV** was in cents under the head "Value"; now in the
  currency's units under "Money (EUR)", and its axis in the currency.
- **Outboard and Talkback read whole on every load.** Without an index on
  their dates, five tables were scanned in full, so a load grew with the
  community, not with the days. Migration 0010; a test runs `EXPLAIN QUERY
  PLAN` on every statement of a 7-day, month and 90-day load and fails on
  a full scan of a dated table. With 5,000 old pack downloads added, a
  30-day load read 27,043 rows without it and 22,044 with it.
- **An AI reading of other days.** Asking the AI, then choosing other days
  before it answered, showed the old reading beside the new figures, and
  could leave the button on "Reading…". A reading asked for other days is
  now dropped.
- **Dead code**: an unused `change()`, a second `plural` in three files,
  unused imports.

Cost after the review, measured the same way on a copy of the seeded
site: 7 statements a load; 10,674 rows for 7 days, 22,044 for 30, 22,674
for 90, 17,348 for this month; the overview 1 statement, 4 rows.

Left as they are, and why:

- "Other pages" and "Other presses" add up the visits of the slices they
  fold, so a visit to two folded pages counts twice there. (Counted
  exactly since the fourth reading, below.)
- Hours and weekdays use the browser's offset now for every day of the
  range, so across a change to or from summer time they are an hour out
  for part of it.
- A bought gift counts twice in "Bought or given": once paid, once taken.
  An order does not record that it was a gift.
- To find the latest three campaigns, every contact of every campaign is
  read: a few hundred rows today, growing with outreach, not with visits.
- The pages' "before" cuts views at the time of day, while visits are cut
  by when they began: a page's change can differ from the site's by a
  visit or two near the cut.

### Read a third time (15 December)

Read again against a fresh copy of the seeded site (4,104 visit rows, the
edge orders of the second reading): visits, download, pricing, pages,
sources, hours, weekdays and days by SQL for 7 days, and paid orders,
money, gifts and trials now and before for 7 and 30 days, this month and
90 days, all as the API says; no slice under three in any answer. What it
found, each fixed with a test that fails without the fix:

- **"Most" in What to try.** "Most visitors who came from another site
  came from google.com (45)" was said of 45 out of 119, and "most of them
  from /" of the page most visits came in on, however few that was. Now
  "most" only for more than half, "more than from any other site (45 of
  the 119 that came from one)" otherwise, and nothing when two are level.
  A language the site speaks is named: "read in German", not "in de".
- **"The biggest rise"** was given to google.com (+12) when youtube.com,
  one or two the week before, may have risen 13; now only when no other
  site is level or can have risen as far.
- **Twenty-four days were headed "Hour"** in their table and CSV, since a
  chart of 24 columns was taken for the hours. The hours chart now says
  it is one (`keyName`).
- **A failed load** left the thirty days' figures under a pressed "7
  days"; it now clears them and shows only the error and "Try again".
- **"No trial is a week old yet"** was said with no trial at all (the live
  shop today); now "No trials yet".
- **999,950** read "1000K"; now "1M".
- **Arrowing through a chart** told a screen reader nothing; each column
  reached is now said aloud (a polite live region), and nothing after
  Escape.

Cost, measured with the same wrapper on that copy: unchanged at 7 D1
statements a load (the fixes are in the words, not the queries); 10,028
rows for 7 days, 22,474 for 30, 23,252 for 90, 17,328 for this month;
4 KV lists and 5 gets; the overview 1 statement, 4 rows.

Left as they are, and why (with those above):

- "This month" after the 28th sets 29 to 31 days beside a shorter month
  before: visits a day at a time, but the shop's counts whole, so a long
  month has a day or three more to count.
- A source's "before", a page's "came in" and a download count are 0 when
  none, "under 3" for one or two: the two are told apart, as small-cell
  tables do, so "under 3" says there were some. No name is shown that is
  not already shown for three visits or more.

### Read a fourth time (15 December)

Read again on a fresh copy of the seeded site (4,104 visit rows and the
edge orders, plus visits from an 80-character site name, a 100-character
search word and question, and a press out to a long host). Visits,
download, pricing, pages, sources, hours, weekdays, days and countries by
SQL for 7 and 30 days and this month all match the API, and the page's
tiles match the API (98 visits against 51, +92%; 12 pressed download, 12%
against 4%; 2 paid orders, 178 €, against 2 before, 10 € · $64; the order
paid 90 minutes after the cut counted in neither period). What it found,
each fixed with a test that fails without the fix:

- **"Other pages" and "Other presses" counted a visit once per slice.**
  One visit that opened three pages nobody else opened read "Other pages:
  3 visits", and was shown although an Other of fewer than three visits
  never should be. The two statements that read pages and presses now
  also count the visits of the small slices together, each once, and
  Other is shown only when that reaches three (`fold` takes Other's own
  count). Still 7 statements a load; rows on the seeded copy: 7 days
  10,132 to 10,820, 30 days 22,578 to 23,877, 90 days 23,356 to 24,659,
  this month 17,432 to 18,660.
- **A visitor's long word widened the page on a phone.** A 100-character
  word with no space, searched for and not found by three visits, went
  into "What stands out" and "What to try", which did not wrap: the page
  became 993 px wide on a 375 px phone, which the phone then zoomed out
  to fit. The phone test now also checks the screen stays 375 px (a
  phone that zooms out makes a too-wide page look as wide as its screen).
- **"Pressed download 1.5x as often" from three presses** where two were
  to be expected. A site is now named for it only from five presses.
- **"How this is counted"** said every press under three is folded, while
  "What visits did" shows "Started a checkout: 1". It now says those steps
  are totals of the whole site, like hours and days, and can be 1 or 2.
- **Jump to on a phone** left the section's heading behind Backstage's own
  row of sections (three rows high there); it now lands below it.
- **A still mouse took a chart from the keyboard.** Reading a chart with
  the arrow keys, a mouse resting on the page took over when the page
  scrolled the chart under it (the browser reports that as entering a
  column): the tooltip jumped to the day under the mouse and a screen
  reader was told nothing more. Found when the statistics test failed in
  the full suite, where the page lay differently. While the keyboard reads
  a chart, only a mouse that moves takes over now.

Left as they are, and why:

- Choosing two ranges that differ by a day and subtracting can tell how
  many visits a named site sent on that day, one or two included. Nothing
  new is named that way (a site is named only when it sent three or more
  in a range shown), the crew alone reads it, and closing it would take
  noise added to every count.
- When direct visits are one or two they are folded into "Other sites",
  which then holds visits that came from no site: only in a range of a day
  or two, and it names nothing.


## Words and pictures from Notion (15 December)

The owner, 15 December: "why not ... use a notions page that gets read by
the website ... so you can just add pictures and descriptions and feature
news and declarations and explanations ... and introductions to a handbook
with different categories to notion and auto-read that to different parts
in the website", and "i got a notion account with [address withheld] ..
use that one".

### What the owner sets up, once

1. **A page.** In Notion, a page named, say, *djmanzo website*. Everything
   the site reads sits under it.
2. **A connection.** At app.notion.com/developers/connections: *New
   connection*, authentication *API token*. Read is enough for the site;
   *update* and *insert content* also let a session write to it. Copy the
   token.
3. **Share the page with it.** On the page: ••• → *Connections* → *Add
   connection* → the one just made. The site reads nothing else.
4. **Give the site the token.** In Cloudflare: Workers & Pages → *djmanzo*
   → Settings → *Variables and Secrets* → add a secret `NOTION_TOKEN`.
   Optionally, also add `NOTION_ROOT` set to the page's id (the 32
   characters at the end of its address). Then only databases on that page
   are read, even if the connection is given others.
5. **Give the sessions the token**, so they can write: the cloud
   environment's *Network secrets*, host `api.notion.com`, header
   `Authorization`, value `Bearer <token>`. The token is never pasted into
   a chat.

Then a session creates the four databases with `node scripts/notion.mjs
setup <page id>`, or the owner makes them by hand with the columns below.

### From a session: `scripts/notion.mjs`

```
node scripts/notion.mjs setup <page id or address>   # the four databases, where missing
node scripts/notion.mjs publish news/0.99.md …       # one row per file
node scripts/notion.mjs refresh                      # the site reads Notion now
```

A file to publish is the entry's words in Markdown under a few lines of
its own. Every line but `section` and `title` may be left out:

```
---
section: features          # news, features, handbook or screenshots
title: A crate in words
summary: Say what you want, and the crate fills itself.
version: 0.95.0
date: 2026-12-12
category: Library
language: en               # en when left out
slug: crate-in-words       # made from the title as the site makes it, when left out
picture: ../screenshots/dig--daylight.png   # a file (uploaded, 5 MiB at most) or an https address
order: 2
highlight: yes
published: yes             # yes when left out
---
The words of the page.
```

- `setup` makes only the databases the page lacks, with exactly the
  columns the site reads. It finds them as the site does: by name in any
  case, and under the page alone.
- `publish` replaces a row with the same slug and language (a screenshot,
  which has neither, by its name). The old row goes to Notion's trash only
  once the new one is saved, so a refusal leaves the old one showing. It
  refuses before writing anything when a file has no section or title, or
  its picture is too large or not a PNG, JPEG, WebP or GIF.
- The token is `NOTION_TOKEN`, or none at all where the environment's
  Network secret adds it for `api.notion.com`.

### The four databases

Each is found by its name, among the databases shared with the
connection. A row shows on the site once its **Published** box is ticked.
A column a database lacks is simply empty.

| Database | Shown at | Columns read |
| --- | --- | --- |
| **News** | `/releases`, above the versions: "News", newest four | Name, Summary, Date, Kind, Picture, Language, Slug, Order, Highlight, Published |
| **Features** | `/features`, under the heading: "New in djmanzo", six | Name, Summary, Version, Date, Category, Picture, Language, Slug, Order, Highlight, Published |
| **Handbook** | `/handbook` by Category, each chapter at `/handbook/<slug>` | Name, Summary, Category, Order, Picture, Language, Slug, Published |
| **Screenshots** | wherever the site shows the app (the tour, the features' areas, karaoke) | Name, Summary, Screen, Theme, Skin, Picture, Published |

- **Name** is the title. **Slug** is the address word; without one it is
  made from the title. **Order** comes first, then **Date** newest first.
- **Language** is a code the site speaks (`en`, `de`, `ja`, …). Rows that
  share a slug are one entry in several languages: a visitor reads theirs,
  else English, else any.
- **Picture** is a file uploaded to the row, or a link. **The page itself**
  is the entry's words: headings, lists, quotes, code, tables, pictures,
  callouts, toggles and columns all come through.
- **Screenshots** need **Screen** as `docs/screenshots/` names it (`dig`,
  `perform`, `karaoke`, `autopilot`, `launcher`, …), and **Theme** (and
  **Skin**) as the application's picker shows it ("Caribbean", "Organic
  Base"). One of them comes before the site's own picture for that screen
  and look.

### How it is read

- **Every ten minutes** (the Worker's `scheduled`, cron `*/10 * * * *`),
  and at once on `POST /api/content/refresh` (once a minute at most), the
  Worker searches for the four databases, queries their published rows,
  and keeps one document in KV (`worker/notion.ts`). The pages read it
  from `GET /api/content?section=…&lang=…`; one entry at
  `/api/content/<section>/<slug>`.
- **A row's page is read only when Notion says the row changed**
  (`last_edited_time`), as Markdown (`GET /v1/pages/{id}/markdown`). It is
  made into HTML by `shared/notionmd.ts`, which escapes everything. Links
  go only to https or this site's own paths. A signed Notion address is
  never linked. Notion's own blocks a visitor cannot open (a child page, a
  database, a meeting note) are left out.
- **Pictures are copied into R2 once** (`djmanzo-media`, under `notion/`)
  and served from `/media/notion/…` for good. Notion's addresses last an
  hour, and the same file signed another hour is the same copy. Only PNG,
  JPEG, WebP, GIF and AVIF up to 15 MB are taken; never SVG, which can
  carry script. Each copy's width and height are read from its first bytes
  and kept with it, so a screenshot is laid out at its shape before it
  loads.
- **It costs little.** Five Notion requests a run. The document is written
  to KV only when it changed, or an hour after the last write (KV's free
  plan writes 1,000 a day). Without `NOTION_TOKEN` nothing is read and
  nothing written.
- **When Notion refuses or is down**, the last good document stays and the
  reason is kept in its `problems`: a database missing or named twice, a
  token refused. `GET /api/admin/content` shows it to the crew.
- **The handbook** is a page of words like the blog. The Worker writes it
  (`worker/seo.ts`), for search engines too, and the sitemap lists its
  chapters. `index.html`'s list of word pages now names it; a test holds
  that list to the router's.

### Tests

- `test/notionmd.test.ts` covers the Markdown: headings, marks, lists,
  pictures, Notion's blocks, private blocks dropped, and links and attacks.
- `test/notion.test.ts` stands in for Notion, R2 and KV. It covers:
  - nothing read without a token;
  - the four databases by name, published rows only, the token and the
    version on every call;
  - safe HTML with pictures copied and never Notion's addresses;
  - a page read again only when it changed;
  - the last good document kept on a refusal;
  - a missing database named, and only the shared page's databases read;
  - two databases with one name;
  - the visitor's language, the order, and the routes;
  - refresh once a minute;
  - what a picture may be, and the keys and serving of copies;
  - sizes from PNG, GIF, WebP and JPEG headers;
  - the owner's screenshot picked first;
  - KV written only when something changed.
- `test/notionscript.test.ts` drives `scripts/notion.mjs` against a
  Notion that keeps what it is given and refuses what Notion refuses (a
  column a database lacks, a value of the wrong kind, a file not sent).
  Then the Worker reads it back:
  - the databases made under the page, only with columns the site reads,
    none twice;
  - a feature in two languages, its picture uploaded and copied, its
    columns and words on the site;
  - publishing again replaces only its own language's row, after the new
    one is saved;
  - a screenshot replaced by its name, an address kept as an address;
  - the refusals, before anything is written;
  - page ids from addresses.
- A browser test covers the Features cards in German (opening in place,
  their headings under the card's), the news on `/releases`, the handbook
  from the footer, and nothing shown when nothing is written.
- **Mutation-tested**, each failing its test:
  - always reading a page again;
  - the signature kept in a picture's key;
  - unpublished rows asked for;
  - the last good document forgotten on a refusal;
  - SVG taken;
  - the token left off;
  - the picker ignoring Notion;
  - a PNG's sides swapped;
  - the size not kept with the copy;
  - KV written every run;
  - the handbook missing from `index.html`'s list;
  - and in the script: accents kept in a slug, the old row trashed before
    the new one is saved, no language by default, a column misnamed,
    names read in one case only, an address's query read as the id, and
    screenshots not replaced by their name.

**Not yet proven:** none of this has met the real Notion. There is no
token here yet, so the requests are written to Notion's documentation of
1 December 2026 and checked against a stand-in. The first run with the
owner's token is the proof. `GET /api/admin/content` will say plainly if
a database or a column is not what the site expects.

## System requirements, measured (16 December)

The owner asked for a system requirements section: the least that runs
djmanzo usefully and the least that runs it reliably, for every system, in
every language. There was none; the facts were scattered over a download
note, the assistant's "Does it run on my computer?" and three features'
caveats.

- **Where**: a home-page section just above the downloads
  (`sections/Requirements.svelte`), each system's download card linking to
  it, a footer link on every page, and its own address,
  `/system-requirements`, which opens the home page on it and which the
  Worker renders for search engines in all seventeen languages, with the
  requirements in the SoftwareApplication data and the sitemap.
- **Words**: `i18n/requirements.ts` (English and the six carried languages)
  and `i18n/requirements-packs.ts` (the ten packed ones, which each pack
  reads, and the Worker reads without the packs). `test/requirements.test.ts`
  holds every translation's figures (versions, GB, MB, decimals) to
  English's; breaking one German and one Turkish figure failed it.
- **`public/llms.txt`**: the plain summary AI assistants read, its figures
  held to the same English by the same test.

**How the numbers were found.** The OS floors were read from the shipped
programs: the Mac apps' `LC_BUILD_VERSION`/`LC_VERSION_MIN_MACOSX` (Intel
10.15, Apple silicon 11.0, Karaoke 10.13 with its speech helper at 10.15)
and `LSMinimumSystemVersion`; the Linux binary's newest glibc symbol (2.35)
and the `.deb`'s dependencies (WebKitGTK 4.1, GTK 3, ALSA); the Windows
build's toolchain (Rust 1.97, whose standard library needs Windows 10) and
WebView2. The hardware was measured on djmanzo 0.105.0 for Linux, null
audio, on a 4-core 2.1 GHz Xeon with 16 GB and no GPU, with `taskset` for
2 and 1 cores:

| | measured |
|---|---|
| idle | about 0.4 GB (the whole process tree's PSS) |
| one 6-minute track loaded and playing | 0.9 GB, peak 1.2 GB while it is prepared |
| two / four 10-minute tracks loaded | 1.9 GB / about 5 GB |
| preparing a new 6-minute track (analysis, built-in stems) | about 20 s on 4 cores, 25 s on 2 (about 35 CPU-seconds) |
| 1 core | over a minute busy reading two tracks into the library; not usable |
| the audio thread, two decks | about 2% of one core; its wait per wake-up 0.1 to 0.5 ms of a 5.3 ms period |
| drawing without graphics acceleration | about 8 frames a second with decks scrolling |
| stems kept on disk | up to 2 GB (`STEMS_CACHE_BYTES`) |

None of it proves how anything sounds: the machine has no sound card. The
Windows build has still not been run on Windows, and the section says so.

**Also fixed**: in-page links (`#requirements`, the features page's areas,
the skip link) did not scroll. The jump fired `popstate`, the page was shown
again under it, and the smooth scroll stopped where it began; `App.svelte`
now scrolls to them itself.
