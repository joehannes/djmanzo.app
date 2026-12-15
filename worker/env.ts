/**
 * Secrets the Worker reads, set with `wrangler secret put`. Every one is
 * optional: a provider whose keys are missing is simply not offered, and
 * with no payment provider at all the shop runs in demo mode and says so.
 */
export interface Secrets {
  /** Extra school e-mail domains, comma-separated, whose verified addresses get the student price. */
  STUDENT_DOMAINS?: string;
  /** Comma-separated e-mail addresses whose sign-in opens Backstage. */
  ADMIN_EMAILS: string;
  /** GitHub account ids (numbers) whose sign-in is the crew's: the owner's own. */
  ADMIN_GITHUB_IDS?: string;
  /** SHA-256s (hex) of addresses whose verified sign-in is the crew's: the owner's own, kept out of the public repository. */
  ADMIN_EMAIL_HASHES?: string;
  /** A bearer token that opens Backstage before any sign-in provider exists. */
  ADMIN_TOKEN: string;
  /** Ed25519 private key, PKCS#8, base64. Signs every licence, and every voucher (`worker/voucher.ts`). */
  LICENCE_PRIVATE_KEY: string;
  /**
   * A variable: more public keys (raw 32 bytes, base64, comma-separated)
   * whose vouchers `/redeem` believes besides the shop's own — for a gift
   * signed outside this site with a key the owner trusts.
   */
  DJMANZO_GIFT_KEYS: string;

  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /** Sign in with Apple: the Services ID, the team, and the key made for it (a .p8, PEM or bare base64). */
  APPLE_CLIENT_ID: string;
  APPLE_TEAM_ID: string;
  APPLE_KEY_ID: string;
  APPLE_PRIVATE_KEY: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  DISCORD_CLIENT_ID: string;
  DISCORD_CLIENT_SECRET: string;
  FACEBOOK_CLIENT_ID: string;
  FACEBOOK_CLIENT_SECRET: string;
  MICROSOFT_CLIENT_ID: string;
  MICROSOFT_CLIENT_SECRET: string;
  /** Patreon: a sign-in, and the way a person shows their own Patreon page as verified. */
  PATREON_CLIENT_ID: string;
  PATREON_CLIENT_SECRET: string;
  /** A variable: djmanzo's own Patreon campaign id, so its patrons are marked as supporters. */
  PATREON_CAMPAIGN_ID: string;
  /** A variable: djmanzo's own account on GitHub Sponsors (a login), so its sponsors who sign in with GitHub are marked as supporters. */
  GITHUB_SPONSORS_LOGIN: string;
  /** Read-only, joehannes/djmanzo only: lets the site hand out a private repository's release files (`worker/update.ts`). */
  GITHUB_RELEASES_TOKEN?: string;
  /** How many computers one person may have djmanzo activated on at once (`worker/activations.ts`); 3 when unset. */
  MAX_ACTIVATIONS?: string;
  /** Ko-fi's webhook verification token (Ko-fi → Settings → API), for /api/webhooks/kofi. */
  KOFI_VERIFICATION_TOKEN: string;
  /** Buy Me a Coffee's webhook secret, for /api/webhooks/buymeacoffee. */
  BUYMEACOFFEE_WEBHOOK_SECRET: string;
  /**
   * A variable: the callback path a provider app was registered with, when it
   * is the one used until 18 October (`/auth/callback`). Unset: `/callback`.
   */
  OAUTH_CALLBACK_PATH: string;
  /**
   * A variable: the one address every sign-in runs on, the one registered
   * with each provider (`https://djmanzo.shop`). A sign-in started on any
   * other address of the site is sent on to it. Unset: wherever it started.
   */
  SIGN_IN_ORIGIN?: string;
  /**
   * A variable: the site's IndexNow key (`worker/indexnow.ts`), public by
   * design and served as `/<key>.txt` from public/. Unset (the tests, the
   * `test` environment), no engine is told of anything.
   */
  INDEXNOW_KEY?: string;

  STRIPE_SECRET_KEY: string;
  STRIPE_PUBLISHABLE_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  PAYPAL_CLIENT_ID: string;
  PAYPAL_CLIENT_SECRET: string;
  /** "live" or "sandbox" (the default). */
  PAYPAL_ENV: string;
  /** Dodo Payments (`worker/dodo.ts`), optional, beside Stripe: the API key, from Dodo's dashboard → Developer → API keys. */
  DODO_API_KEY?: string;
  /** The webhook endpoint's signing secret (`whsec_…`), from Dodo's dashboard → Developer → Webhooks. */
  DODO_WEBHOOK_SECRET?: string;
  /** The one-time, pay-what-you-want products each order's price is laid on, one per currency the shop charges in (`pdt_…`): Dodo is offered only in a currency that has one. */
  DODO_PRODUCT_EUR?: string;
  DODO_PRODUCT_USD?: string;
  /** "live" or "test": which of Dodo's two hosts the key belongs to. Unset, the key's own prefix says (`dodo_live_…`), else test. */
  DODO_ENV?: string;
  /** Bank details shown for a manual transfer; the transfer option is offered only when set. */
  BANK_TRANSFER_DETAILS: string;
  /** Resend's API key: e-mail to buyers (`worker/mail.ts`). */
  RESEND_API_KEY?: string;
  /** Who that e-mail is from, on a domain verified at Resend: `djmanzo <hello@example.org>`. */
  MAIL_FROM?: string;
  /** A line printed on every receipt, such as how VAT is handled. */
  RECEIPT_NOTE?: string;

  /** Claude: with `AI_PROVIDER=claude` the site's AI, and a writer of the crew's letters. Settable in Backstage, kept sealed. */
  ANTHROPIC_API_KEY: string;
  /**
   * A YouTube Data API v3 key, for the crate's search. Searching YouTube has
   * no keyless route: the embed player can play an id but cannot find one. Set
   * it with `npx wrangler secret put YOUTUBE_API_KEY`. Without it the crate
   * searches only the records it already carries and says so.
   */
  YOUTUBE_API_KEY: string;
  /** The workspace a key made outside any workspace spends from (`wrkspc_…`); a key made inside one needs none. */
  ANTHROPIC_WORKSPACE_ID: string;
  /** The model the guide speaks through; without one, the newest the key can use (`worker/model.ts`). */
  GUIDE_MODEL: string;
  /** The model that drafts blog posts; the same rule. */
  BLOG_MODEL: string;
  /** How many guide turns a day the site pays for, all visitors together (default 400). */
  GUIDE_DAILY: string;
  /** The model that screens new accounts' posts in Talkback; the same rule as the guide's. */
  MOD_MODEL: string;
  /** How many posts a day Claude screens, all together (default 200). */
  MOD_DAILY: string;
  /**
   * Who speaks for the guide, screens posts, drafts the blog and reads
   * Insights: any writer of `worker/writers.ts` ("claude", "openrouter",
   * "openai", "gemini", "groq", …), but only once its key is set; "off"; or
   * by default Workers AI within its free daily allowance (`worker/model.ts`).
   */
  AI_PROVIDER: string;
  /** The Workers AI model; without one, the default in `worker/model.ts`. Settable in Backstage. */
  WORKERS_AI_MODEL: string;
  /**
   * OpenRouter (`AI_PROVIDER=openrouter`): one key, many makers' models, and
   * a free tier that costs nothing per token. The key is free to make and is
   * still a key -- OpenRouter will not answer without one, even for the
   * models it gives away. `OPENROUTER_MODEL` names which; unset, the Worker
   * takes the fitting free one. Both are settable in Backstage. The same key
   * drafts the crew's letters (`worker/openrouter.ts`), where a model can also
   * be picked per letter.
   */
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  /** The Claude model the crew's letters are written with; unset, `BLOG_MODEL`'s rule. */
  CLAUDE_MODEL?: string;
  /**
   * The other writers of the crew's letters (`worker/writers.ts`), each a key
   * and the model it writes with. All settable in Backstage, kept sealed;
   * a model left unset is picked from the provider's own list.
   */
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  MISTRAL_API_KEY?: string;
  MISTRAL_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_MODEL?: string;
  XAI_API_KEY?: string;
  XAI_MODEL?: string;
  CEREBRAS_API_KEY?: string;
  CEREBRAS_MODEL?: string;
  TOGETHER_API_KEY?: string;
  TOGETHER_MODEL?: string;
  /** The neurons a day this site may spend of Workers AI's free 10,000 (default 6,000). */
  AI_NEURONS_DAILY: string;

  /**
   * The imprint (Austria's ECG §5 and MedienG §25), set as variables. Until
   * all three are set nobody can upload, post, comment or vote (the owner's
   * choice, 18 October): a site that hosts what others write must say who
   * runs it.
   */
  IMPRINT_NAME: string;
  IMPRINT_ADDRESS: string;
  IMPRINT_EMAIL: string;
  /**
   * Where replies to a campaign should go, when that is not the imprint's
   * address. A campaign is written to be answered, so this is usually a
   * mailbox a person reads rather than the one receipts come from.
   */
  OUTREACH_REPLY_TO: string;
  /** Turnstile, when set: a new account proves it is a person before posting. */
  TURNSTILE_SITE_KEY: string;
  TURNSTILE_SECRET: string;
  /** The owner's own donation page, offered as "Support djmanzo" when set. */
  SUPPORT_URL: string;
  /**
   * The site's Notion connection (an internal connection's API token, read-only is enough):
   * news, features, the handbook and pictures read from the owner's Notion page (`worker/notion.ts`).
   * A secret, set by the owner; without it the pages show what they showed before.
   */
  NOTION_TOKEN: string;
  /** The id of the Notion page the four databases sit under, when more than one page is shared with the connection. */
  NOTION_ROOT: string;
}

/** Bindings that exist once the owner has made them: D1 for Outboard and Talkback, R2 for their files. */
export interface Optional {
  DB: D1Database;
  /** The bucket `djmanzo-media`: packs and pictures. Until R2 is enabled, uploads stay closed (the owner's choice). */
  MEDIA: R2Bucket;
}

export type AppEnv = Omit<Env, keyof Secrets> & Partial<Secrets> & Partial<Optional>;
