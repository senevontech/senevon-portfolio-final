export type Bucket = "hour" | "day";

export type BreakdownRow = { label: string; views: number; visitors: number };

export type SeriesPoint = { t: string; views: number; visitors: number };

export type VitalRow = {
  metric: "LCP" | "INP" | "CLS" | "FCP" | "TTFB";
  samples: number;
  p75: number;
  good: number;
  needs_improvement: number;
  poor: number;
};

export type Stats = {
  totals: { views: number; visitors: number };
  previous: { views: number; visitors: number };
  series: SeriesPoint[];
  pages: BreakdownRow[];
  referrers: BreakdownRow[];
  campaigns: BreakdownRow[];
  countries: BreakdownRow[];
  devices: BreakdownRow[];
  browsers: BreakdownRow[];
  os: BreakdownRow[];
  vitals: VitalRow[];
  slow_pages: { label: string; p75: number; samples: number }[];
};

export type Live = {
  live_visitors: number;
  minutes: { t: string; views: number }[];
  active_pages: { label: string; visitors: number }[];
  recent: {
    created_at: string;
    path: string;
    referrer_host: string | null;
    device: string | null;
    browser: string | null;
    country: string | null;
  }[];
};

export type ContactMessage = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  source: string | null;
  status: string;
  created_at: string;
};

export type CareerApplication = {
  id: string;
  role_id: string | null;
  role_title: string | null;
  team: string | null;
  name: string;
  email: string;
  phone: string | null;
  location: string | null;
  portfolio: string | null;
  resume_url: string | null;
  message: string | null;
  source: string | null;
  status: string;
  created_at: string;
};
