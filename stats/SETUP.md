# What the owner sets up by hand

The site runs without any of this, in its labelled **demo mode**: every
checkout and sign-in screen says so, and a demo purchase unlocks nothing in
djmanzo. Each setting below turns one real thing on. None of them belongs in
this repository; it is public.

Set a **secret** with `npx wrangler secret put NAME` (or in the Cloudflare
dashboard: Workers & Pages → djmanzo → Settings → Variables and Secrets →
*Encrypt*). A plain **variable** goes in the same place unencrypted, or in
`wrangler.jsonc`'s `vars` if it may be public. `keep_vars` is on, so what is
set in the dashboard survives a deploy.

## 1. Deploying

| What | Where it goes | Notes |
|---|---|---|
| Cloudflare API token | your machine (`wrangler login`) or a CI secret `CLOUDFLARE_API_TOKEN` | Permissions: Workers Scripts edit, Workers KV edit, D1 edit, R2 edit, Workers AI read |
| Cloudflare account id | CI secret `CLOUDFLARE_ACCOUNT_ID` | Only for deploying from CI; `wrangler login` needs none |
| Read access to djmanzo for `app/` | a deploy key or token wherever `git submodule update` runs | djmanzo is private. The site **builds without** `app/`; only the tests and `npm run facts:drift` read it |

**From this repository, by itself:** `.github/workflows/deploy.yml` builds and
deploys on every push to `main` (and by hand, Actions → Deploy → Run workflow),
database migrations first. It needs the repository secrets
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; `APP_READ_TOKEN` (read
access to joehannes/djmanzo) adds the unit tests before deploying.

**If the djmanzo Worker is connected to Git in the Cloudflare dashboard**
(Workers & Pages → djmanzo → Settings → Builds), it still points at
joehannes/djmanzo with `website/` as its root, which no longer exists:
disconnect it, or point it at joehannes/djmanzo.app with the root `/` and
build command `npm run build` — and then leave the workflow's secrets unset,
so the site is deployed one way only.

By hand: `npm run deploy`. Database changes: `npx wrangler d1 migrations apply djmanzo --remote`.

## 2. Signing in

Each provider is offered once its client id is set, and never before. The
easiest place to set them is **Backstage → 🙋 Sign-in**: each provider's
fields, the exact address to register with it, its console and its steps,
with no deploy; a value set there wins over a Worker secret of the same
name, and a secret is shown back only by its last four characters. The
same names also work as Worker secrets (`npx wrangler secret put …`).
The address to register with every provider is
`https://<site>/callback/<provider>` (today
`https://djmanzo.johannes-neugschwentner.workers.dev/callback/google`, and
so on); Backstage shows each one.

| Provider | Names |
|---|---|
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Apple | `APPLE_CLIENT_ID` (the Services ID), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (the whole text of the .p8 file; needs the paid Apple Developer Program) |
| Facebook | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` (the App ID and App secret) |
| Instagram | `INSTAGRAM_CLIENT_ID`, `INSTAGRAM_CLIENT_SECRET` (professional accounts only) |
| Microsoft | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` |
| X | `X_CLIENT_ID`, `X_CLIENT_SECRET` (OAuth 2.0) |
| TikTok | `TIKTOK_CLIENT_ID` (TikTok's client key), `TIKTOK_CLIENT_SECRET` |
| LinkedIn | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` |
| Twitch | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` |
| Discord | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` |
| GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (github.com → Settings → Developer settings → OAuth Apps) |
| LINE | `LINE_CLIENT_ID` (the Channel ID), `LINE_CLIENT_SECRET` (the Channel secret) |
| Patreon | `PATREON_CLIENT_ID`, `PATREON_CLIENT_SECRET`, `PATREON_CAMPAIGN_ID` |

`TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` (Cloudflare dashboard → Turnstile)
put a bot check in front of new accounts.

`ADMIN_EMAILS` (comma-separated addresses) and `ADMIN_TOKEN` are two of the
keys to Backstage; see below.

**Backstage, the admin pages**, are at `https://<site>/backstage`, and they
are only for the accounts on its list. To anyone else, signed in or not,
that address is the site's ordinary "Not here" page, and every
`/api/admin/…` call answers exactly as a call that does not exist (404,
`No such thing.`). `/admin` is no longer an address. The Account page links
to Backstage only for an account on the list. Who is on it:

- **The owner, always**: the GitHub account in `ADMIN_GITHUB_IDS` (by its
  numeric id) and any account whose confirmed e-mail address hashes to one
  in `ADMIN_EMAIL_HASHES`. Both are in `wrangler.jsonc` and also written in
  `worker/auth.ts`, so a variable removed, emptied or mistyped falls back to
  the owner instead of to nobody. Nothing in Backstage can take the owner
  off.
- **The addresses in `ADMIN_EMAILS`**, a Worker secret, as you set them.
  Backstage shows them but cannot change them.
- **The list kept in Backstage**, under *🚪 Who may open it*: add an
  address or take one off there (at most fifty; nobody can take their own
  address off, someone else on the list can). It is read on every request,
  so someone taken off is out with their next one.

Only an address a sign-in provider confirmed counts, never one typed in for
receipts. Someone not on the list, a former crew member included, also
loses what the crew may do outside Backstage: marking the answer on anyone's
Talkback post, promoting a post, and seeing unlisted Outboard items.

Besides the list there are two keys:

- **The crew password**, a second key for the accounts on the list and
  nothing more. There is no default. Once you are in, set one under *🔒 The
  crew's password* (at least 10 characters), and change it there whenever
  you like. From then on an account on the list gives it too, once in each
  browser, and Backstage stays open there for 12 hours; the browser that
  set it has just given it, so it stays in. Given by anyone else it opens
  nothing and is answered as a call that does not exist. It is kept only as
  a salted PBKDF2 hash. One address gets ten wrong tries per quarter of an
  hour; right ones do not count.
- **`ADMIN_TOKEN`**, a Worker secret you choose: the way in when no account
  on the list is to hand, or the password is forgotten. Scripts send it as
  `Authorization: Bearer <token>`. Backstage offers no field for it to a
  browser off the list, so give it to the Worker yourself, from the
  browser's console on the site, then open `/backstage`:

  ```js
  await fetch("/api/auth/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: "<the token>" }) });
  ```

  That signs the browser in as the shared "Owner" account for 30 days.
  Signed in with an account on the list, the password field takes the token
  too. Set or change it with `npx wrangler secret put ADMIN_TOKEN`, or in
  Cloudflare → Workers → djmanzo → Settings → Variables and Secrets.
  `crew-secret` is only the local test setting in `wrangler.jsonc`'s
  `test` environment, never the live site's.

An "Owner" session the crew's password made before 12 December opens
nothing any more: the password no longer signs anyone in on its own. Visits
to Backstage are not counted in Insights.

## 3. Selling

| What | Secrets |
|---|---|
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`. The webhook endpoint to register in Stripe is `https://<site>/api/webhooks/stripe` |
| PayPal | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV` (`live` or `sandbox`) |
| Dodo Payments (optional, beside Stripe) | `DODO_API_KEY`, `DODO_PRODUCT_EUR` and/or `DODO_PRODUCT_USD`, `DODO_WEBHOOK_SECRET`, `DODO_ENV` (`live` or `test`; unset, the key's prefix decides). The webhook endpoint to register in Dodo is `https://<site>/api/webhooks/dodo`. See *Dodo Payments* below |
| Bank transfer | `BANK_TRANSFER_DETAILS` (shown at checkout) |
| E-mail to buyers | `RESEND_API_KEY`, `MAIL_FROM` (e.g. `djmanzo <hello@your-domain>`), and `RECEIPT_NOTE`, one line on every receipt (how VAT is handled). See *E-mail to buyers* below |
| Signing licences | `LICENCE_PRIVATE_KEY`: the Ed25519 key whose public half is `DJMANZO_LICENCE_KEY`. Without it the site signs with the development key, which only djmanzo's debug builds believe |
| The imprint | `IMPRINT_NAME`, `IMPRINT_ADDRESS`, `IMPRINT_EMAIL` (required by law before selling in the EU) |
| How many computers at once | `MAX_ACTIVATIONS`, a variable: how many computers one person may have djmanzo activated on at once (3 when unset). They see and remove them on their account page |

### Payments: the setup for an Austrian sole trader with a Wise account

Everything in the table above can also be set in **Backstage → 💳
Payments**, without a deploy. Keys set there are kept encrypted (AES-GCM,
under a key derived from `LICENCE_PRIVATE_KEY`, or `ADMIN_TOKEN` when that
is unset). They win over the Worker secrets of the same name, and the shop
uses them within half a minute. Backstage shows a secret only as its last
four characters. *Check the connections* asks Stripe, PayPal and Dodo
whether the keys work, whether charges and payouts are on, where payouts
go, and whether Dodo's products are there and priced right.

**Recommended: Stripe, paying out to Wise.** One Stripe account takes
cards, Apple Pay and Google Pay in one card form, and also PayPal and EPS
(the Austrian bank-transfer button) once they are switched on. All of it
pays out to your Wise EUR IBAN.

1. Open a Stripe account at stripe.com as an **individual / sole trader
   (Einzelunternehmen) in Austria**, verified with your Austrian passport.
2. Under *Settings → Payouts*, add your **Wise EUR account's IBAN** (Wise
   shows it under the EUR balance). Stripe accepts Wise, but counts it as a
   non-standard account and warns that such payouts fail more often, so
   check that a small first payout arrives.
3. Under *Settings → Payment methods*, turn on **Cards, Apple Pay, Google
   Pay, PayPal and EPS**. PayPal on Stripe is open to EU businesses and asks
   you to connect, or create, a PayPal Business account during onboarding.
   PayPal payments then reach the Stripe balance and pay out to Wise with
   the rest. **The shop offers only what is on here and what its checkout
   finishes**, read from Stripe every ten minutes: for one payment the card
   (with Apple Pay and Google Pay), Link, EPS, PayPal, SEPA Direct Debit,
   iDEAL and Bancontact; for what renews, the card and Link. Something on
   in Stripe that the checkout does not finish yet (Klarna, for one) is not
   offered; *Check the connections* lists what is on, what is offered, and
   what is left out.
4. Under *Developers → API keys*, copy the publishable and secret keys
   into Backstage → 💳 Payments.
5. Under *Developers → Webhooks*, add the endpoint
   `https://<site>/api/webhooks/stripe` for `payment_intent.succeeded`,
   `payment_intent.payment_failed`, `invoice.paid`,
   `customer.subscription.deleted` and `charge.refunded`. Put its signing
   secret (`whsec_…`) in Backstage too. Without it, a payment the bank
   clears later (SEPA Direct Debit) never brings its licence.
6. In Backstage, press **Register this domain for Apple Pay and Google
   Pay**. Apple Pay shows in the card form only on a domain registered with
   Stripe.
7. Press **Check the connections**, then rehearse in Stripe's test mode
   (below), and finally buy something small with a real card and refund it
   from Stripe's dashboard.

**Rehearsing without real money: Stripe's test mode.** In Stripe's
dashboard, switch on *Test mode*, copy its keys (`pk_test_…`, `sk_test_…`)
and a webhook secret made for the test endpoint into Backstage →
💳 Payments. The shop's card form is then Stripe's test form (Backstage
says *Card form: test*). Buy with the card `4242 4242 4242 4242` (any future
date, any CVC); `4000 0027 6000 3184` asks for 3-D Secure; the IBAN
`AT61 1904 3002 3457 3201` is a SEPA Direct Debit that Stripe clears a few
minutes later, through the webhook. Every step happens as with real money:
the address confirmed first, the order, the status card, the e-mails, the
licence. A licence bought in test mode is a rehearsal's: it shows in the
account but unlocks nothing in djmanzo, and its receipt says *[test]*. Put the live
keys back when you are done: while test keys are in, nobody can pay for
real.

### E-mail to buyers

Before anyone pays, the checkout asks where to write to them: the address
their sign-in provider confirmed, at a press, or any other, by a six-digit
code sent to it. That address then gets word of a bank transfer to make or
a payment under way, and the receipt with the licence key (or the gift's
link) once it is paid. It goes out through **Resend** (resend.com; free up
to 3,000 messages a month, 100 a day):

1. Make an account at resend.com, and under *Domains* add a domain you
   own (the site's own, or any). Add the DNS records it shows (SPF and
   DKIM) at your domain's DNS host and wait until Resend says *Verified*.
   Resend sends only from a verified domain.
2. Under *API Keys*, create a key with sending access.
3. In Backstage → 💳 Payments, set **E-mail: Resend API key** (`re_…`) and
   **E-mail: from**, e.g. `djmanzo <hello@your-domain>`. Replies go to
   `IMPRINT_EMAIL`.
4. Set **Receipt note** to the line your receipts must carry; as an
   Austrian *Kleinunternehmer*, for example "Umsatzsteuerfrei aufgrund der
   Kleinunternehmerregelung (§ 6 Abs. 1 Z 27 UStG)". Ask your
   Steuerberater for the exact wording.

Until both keys are set, nothing is e-mailed: an address the provider did
not confirm is kept unconfirmed, the status card says nothing was sent,
and the licence is in the buyer's account as always.

**PayPal on its own** (the PayPal button that is not inside the card form)
is also wired: a PayPal Business account, then an app under
developer.paypal.com → *Apps & Credentials*, whose client id and secret go
in Backstage with mode `live`. Withdraw from PayPal to Wise. You need it
only if you want PayPal's own button as well as the one in Stripe's form.

**Dodo Payments**, optional, beside Stripe (or instead of it). Dodo is a
*merchant of record*: it sells to the buyer on its own page, adds and
files the tax where it is due, and pays you out. In Dodo's dashboard:

1. **Products → a one-time product with *pay what you want* on**, priced
   in EUR, with a minimum at or below the cheapest price the shop can
   charge (a regional price, a discount). The shop lays each order's own
   price on it, so the buyer cannot change it on Dodo's page; with *pay
   what you want* off, Dodo would charge the product's price instead
   (*Check the connections* warns of that). A second such product priced
   in USD lets Dodo take dollar prices too; without it Dodo is offered
   only to buyers whose price is in euros.
2. **Developer → API keys**: a test key first (`dodo_test_…`).
3. **Developer → Webhooks**: the endpoint `https://<site>/api/webhooks/dodo`
   with the events `payment.succeeded`, `payment.processing`,
   `payment.failed`, `payment.cancelled` and `refund.succeeded`; its
   signing secret (`whsec_…`).

Put the key, the product ids and the secret in Backstage → Payments. With a
test key the shop rehearses: the licence is a demo's and the receipt says
[test]. Every plan is sold through Dodo as a prepaid term that does not
renew (as with PayPal). Dodo takes the money before the card's country can
be read, so a regional price is proven afterwards; one the card and billing
address do not back is refunded in full at once, and the buyer told the
price they can show. A refund made in Dodo's dashboard takes the licence
back. None of this has been run against Dodo itself: the tests stand in
for its API as documented (`test/dodo.test.ts`).

**Taxes: worth an hour with a Steuerberater.** As an Austrian
*Kleinunternehmer* (under €55,000 a year) you charge no Austrian VAT. Sales
of software to consumers in other EU countries stay under Austrian rules
until they pass €10,000 a year across the EU; past that you charge the
buyer's country's VAT through the EU's One-Stop-Shop (OSS). Consumers
outside the EU can bring their own rules, the United Kingdom's among them.
When this becomes a burden, a *merchant of record* sells in your name and
files every country's tax: **Stripe Managed Payments** (Austria is
eligible, still in preview, about 3.5 % on top of Stripe's fees), or
**Paddle** (about 5 % + $0.50, with cards, Apple Pay, Google Pay and
PayPal in its own checkout), or **Dodo Payments**, which the site already
hands over to when its keys are set (above). That is a change to make when
sales justify it, not before.

## 4. Downloads from GitHub

djmanzo's releases are on **joehannes/djmanzo, which is private**, so its
release pages and files open for nobody but its collaborators. The site
therefore lists the newest release itself (`GET /api/download`, the home
page's download screen) and hands out each file at `/download/<file>`; the
in-app updater is pointed there too. One download serves every edition — a
licence unlocks the rest — so a buyer and a Hobbyist get the same file:

| What | Where |
|---|---|
| `GITHUB_RELEASES_TOKEN` | secret: a **fine-grained** personal access token for joehannes/djmanzo only, *Contents: read*, nothing else. The site lists the latest release with it and streams the asset to the visitor, so the token never leaves the Worker; it also reads djmanzo's `contracts/release-notes.json` for the release notes page (`/releases`). Without it GitHub allows 60 unauthenticated requests an hour |

The other way is to publish the installers somewhere public (a public
`djmanzo-releases` repository the release workflow also uploads to, or R2).
Either way GitHub serves release assets from its CDN at no cost; what to
avoid is asking GitHub's API on every page view, which is why the site caches
the release list.

## 5. Supporters

`GITHUB_SPONSORS_LOGIN`, `KOFI_VERIFICATION_TOKEN` (webhook `https://<site>/api/webhooks/kofi`),
`BUYMEACOFFEE_WEBHOOK_SECRET` (webhook `https://<site>/api/webhooks/buymeacoffee`), `SUPPORT_URL`; Patreon as above.

## 6. djmanzo's own repository

The application's release workflow reads these **repository variables**
(joehannes/djmanzo → Settings → Secrets and variables → Actions → Variables):

| Variable | Value |
|---|---|
| `DJMANZO_LICENCE_SERVICE` | the site's address; optional since djmanzo 0.90.0, which falls back to `contracts/licence.json` |
| `DJMANZO_MARKETPLACE` | the site's address (where `release-packs.yml` reads Outboard's packs); optional, it falls back to `DJMANZO_LICENCE_SERVICE` |

The store's public key is not a variable any more. Since djmanzo 0.90.0 it is
in the application's code (`dj_app::licence::STORE_KEY`) and in its
`contracts/licence.json`, of which `shared/licence.json` here is a copy; a
release before 0.90.0 took it from a `DJMANZO_LICENCE_KEY` variable that was
never set, and refused every licence the site signed. **Changing
`LICENCE_PRIVATE_KEY` means changing that contract and building a release.**
`<site>/api/licence/public-key` answers `"djmanzo": true` while the key the
site signs with is the one djmanzo's releases check.

## 7. AI

The guide and the blog drafts use Workers AI within its free daily allowance.
`ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_WORKSPACE_ID`, `AI_PROVIDER`)
moves them to Claude; it needs API credit, which a Claude subscription does not
include.
