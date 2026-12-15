/**
 * What Backstage's statistics routes answer, as the page reads them. The
 * Worker's own types (`worker/insights.ts`, `worker/sales.ts`,
 * `worker/campaigns.ts`) are not imported here: they sit beside the
 * Workers runtime's types, which the page is not checked against.
 */

export type Cents = Record<string, number>;

/** The days read and the days set beside them (`worker/insights.ts`: `periods`). */
export interface Period {
  range: string;
  from: string;
  to: string;
  days: number;
  /** The last day is today, counted so far. */
  partial: boolean;
  /** The crew's offset from UTC in minutes east, the hours and weekdays were read in. */
  tz: number;
  before: { from: string; to: string; days: number; cut: number } | null;
  why: "off" | "too-long" | null;
}

/** How much of each period was recorded, and so how the two are set side by side. */
export interface Coverage {
  recorded: string | null;
  mode: "whole" | "per-day" | "none";
  nowDays: number;
  beforeDays: number;
  why: "off" | "too-long" | "too-little" | "nothing" | null;
}

export interface Figures {
  visits: number;
  views: number;
  viewed: number;
  single: number;
  pages: number;
  features: number;
  pricing: number;
  download: number;
  trial: number;
  checkout: number;
  signin: number;
}

/** A site visits came from: "" for none said (Direct), null for the sites under three visits each, together. */
export interface Source {
  value: string | null;
  visits: number;
  before: number | null;
  download: number | null;
}

export interface Count {
  value: string | null;
  visits: number;
}

export interface PageRow {
  path: string | null;
  visits: number;
  views: number;
  seconds: number | null;
  before: number | null;
  entries: number | null;
  exits: number | null;
}

export interface CampaignRow {
  id: string;
  name: string;
  created: number;
  /** What its codes take off: 100 gives the edition (a gift), less is a discount. */
  percent: number;
  contacts: number;
  sent: number;
  failed: number;
  queued: number;
  wroteBack: number;
  lastSent: number | null;
}

export interface Report {
  period: Period;
  coverage: Coverage;
  now: Figures;
  before: Figures | null;
  daily: { day: string; visits: number; views: number; download: number; before: number | null }[];
  hours: number[];
  weekdays: number[];
  sources: Source[];
  who: { country: Count[]; lang: Count[]; device: Count[]; look: Count[] };
  pages: PageRow[];
  searches: { where: string; words: string; times: number; visits: number; found: number | null }[];
  asks: { words: string; times: number; visits: number }[];
  clicks: { what: string | null; times: number; visits: number }[];
  few: { searches: number; asks: number };
  sections: { section: string; visits: number; share: number | null }[];
  homeVisits: number;
  community: { what: string; now: number; before: number | null }[];
  campaigns: CampaignRow[];
}

export interface Split {
  value: string;
  orders: number;
  revenue: Cents;
}

export interface Money {
  days: number;
  since: string;
  to: string;
  currencies: string[];
  daily: { day: string; paid: number; revenue: Cents; trials: number; gifts: number }[];
  paid: number;
  revenue: Cents;
  refunded: { orders: number; revenue: Cents };
  by: { edition: Split[]; plan: Split[]; provider: Split[] };
  trials: { started: number; byEdition: { edition: string; started: number }[] };
  gifts: { taken: number };
  licencesBy: { way: string; count: number }[];
  before: { from: string; to: string; paid: number; revenue: Cents; trials: number; gifts: number } | null;
  conversion: { edition: string; windows: { days: number; trials: number; paid: number }[] }[];
  promos: { campaign: string | null; codes: number; used: number; uses: number; allowed: number | null; off: number; expired: number }[];
  vouchers: { campaign: string | null; name: string | null; given: number; taken: number; allowed: number; passedOn: number; withdrawn: number }[];
  licences: { edition: string; status: string; count: number }[];
  test: { orders: number; revenue: Cents };
  capped: { orders: boolean; promos: boolean; vouchers: boolean; licences: boolean };
}

/** A rule of thumb from the numbers (`worker/insights.ts`: `suggest`). */
export interface Idea {
  area: string;
  saw: string;
  idea: string;
}

/** What `/api/admin/insights` answers. */
export interface InsightsAnswer {
  report: Report;
  ideas: Idea[];
  money: Money;
}

export interface Waits {
  median: number | null;
  n: number;
}

export interface CampaignInsight {
  id: string;
  name: string;
  created: number;
  writer: string;
  gift_mode: string;
  percent: number;
  contacts: number;
  queued: number;
  sent: number;
  failed: number;
  repliers: number;
  replies: number;
  answered: number;
  answeredPeople: number;
  unread: number;
  replyRate: number | null;
  answerRate: number | null;
  firstReply: Waits;
  toAnswer: Waits;
  sends: { day: string; sent: number }[];
  failures: { error: string; n: number }[];
  domains: { domain: string; sent: number; repliers: number }[];
  gift: { given: number; taken: number; allowed: number; used: number; unused: number; passedOn: number; withdrawn: number };
  orders: number;
  revenue: Cents;
}

export interface Drafts {
  offered: number;
  chosen: number;
  seconds: number | null;
  errors: number;
}

export interface WriterInsight {
  writer: string;
  label: string;
  campaigns: number;
  sent: number;
  repliers: number;
  replyRate: number | null;
  taken: number;
  allowed: number;
  takeRate: number | null;
  letters: Drafts;
  answers: Drafts;
}

export interface Insight {
  campaigns: CampaignInsight[];
  writers: WriterInsight[];
  inbound: { replies: number; people: number; unread: number; answered: number; toAnswer: Waits };
  capped: { vouchers: boolean; orders: boolean; records: boolean };
}
