/**
 * What Backstage's statistics routes answer, as the page reads them. The
 * Worker's own types (`worker/insights.ts`, `worker/sales.ts`,
 * `worker/campaigns.ts`) are not imported here: they sit beside the
 * Workers runtime's types, which the page is not checked against.
 */

export type Cents = Record<string, number>;

export interface Totals {
  since: string;
  visits: number;
  views: number;
  bounce: number | null;
  pagesPerVisit: number | null;
  paid: number;
  revenue: Cents;
}

export interface Report extends Totals {
  days: number;
  daily: { day: string; visits: number; views: number }[];
  pages: { path: string; views: number; visits: number; seconds: number | null; entries: number; exits: number }[];
  paths: { path: string; visits: number }[];
  searches: { where: string; words: string; times: number; visits: number; found: number | null }[];
  asks: { words: string; times: number }[];
  clicks: { what: string; times: number; visits: number }[];
  sections: { path: string; section: string; visits: number; share: number }[];
  by: Record<"lang" | "look" | "country" | "device" | "referrer", { value: string; visits: number }[]>;
  funnel: { step: string; visits: number }[];
  before: Totals | null;
  heat: { weekday: number; hour: number; visits: number }[];
  over: { referrer: Series[]; country: Series[] };
  finding: { where: string; searches: number; counted: number; none: number; visits: number }[];
  capped: { views: boolean; orders: boolean };
}

export interface Series {
  value: string;
  visits: number;
  daily: number[];
}

export interface Split {
  value: string;
  orders: number;
  revenue: Cents;
}

export interface Money {
  days: number;
  since: string;
  currencies: string[];
  daily: { day: string; paid: number; revenue: Cents; trials: number }[];
  paid: number;
  revenue: Cents;
  refunded: { orders: number; revenue: Cents };
  by: { edition: Split[]; plan: Split[]; provider: Split[] };
  trials: { started: number; byEdition: { edition: string; started: number }[] };
  conversion: { edition: string; windows: { days: number; trials: number; paid: number }[] }[];
  promos: { campaign: string | null; codes: number; used: number; uses: number; allowed: number | null; off: number; expired: number }[];
  vouchers: { campaign: string | null; name: string | null; given: number; taken: number; allowed: number; passedOn: number; withdrawn: number }[];
  licences: { edition: string; status: string; count: number }[];
  test: { orders: number; revenue: Cents };
  capped: { orders: boolean; promos: boolean; vouchers: boolean; licences: boolean };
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
