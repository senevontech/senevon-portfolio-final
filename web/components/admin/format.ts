const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en");

/** 1,284 / 12.9K: full below 10,000, compact above. */
export function formatCount(n: number) {
  return Math.abs(n) < 10000 ? full.format(n) : compact.format(n);
}

export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { timeStyle: "short" }).format(new Date(iso));
}

/** Labels for series buckets, which arrive as local "YYYY-MM-DDTHH:MM" strings. */
export function formatBucket(t: string, bucket: "hour" | "day", long = false) {
  const [date, time] = t.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const day = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(long ? { weekday: "short" } : {})
  }).format(new Date(y, m - 1, d));
  if (bucket === "day") return day;
  return long ? `${day}, ${time}` : time;
}

export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

/** Round an axis maximum up to a clean value and return evenly spaced ticks. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / count;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  const niceStep = step < 1 ? 1 : step;
  const ticks: number[] = [];
  for (let v = 0; v <= max + niceStep * 0.999; v += niceStep) ticks.push(Math.round(v));
  return ticks;
}

export function countryName(code: string) {
  if (code.length !== 2) return code;
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
