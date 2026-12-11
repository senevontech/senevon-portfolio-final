import { rpc } from "./supabase/rpc";
import { supabaseConfigured } from "./supabase/config";

// Cookieless analytics: nothing is stored in the browser. The server derives an
// anonymous, daily-rotating visitor id from IP + user agent (see the migration).

const enabled = supabaseConfigured && process.env.NEXT_PUBLIC_ANALYTICS_DISABLED !== "true";

export function normalizePath(path: string) {
  const clean = path.split(/[?#]/)[0] || "/";
  return clean.length > 1 ? clean.replace(/\/+$/, "") : "/";
}

function shouldSkip() {
  if (!enabled || typeof window === "undefined") return true;
  if (navigator.webdriver) return true;
  if (window.location.pathname.startsWith("/admin")) return true;
  return false;
}

export function deviceType(): "desktop" | "mobile" | "tablet" {
  const ua = navigator.userAgent;
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
  // iPadOS reports itself as a Mac; touch support gives it away.
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "mobile";
  return "desktop";
}

function browserName() {
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser/.test(ua)) return "Samsung Internet";
  if (/Firefox|FxiOS/.test(ua)) return "Firefox";
  if (/Chrome|CriOS|Chromium/.test(ua)) return "Chrome";
  if (/Safari/.test(ua)) return "Safari";
  return "Other";
}

function osName() {
  const ua = navigator.userAgent;
  if (/Windows/.test(ua)) return "Windows";
  if (/Android/.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iOS";
  if (/Mac OS X|Macintosh/.test(ua)) return "macOS";
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (/Linux/.test(ua)) return "Linux";
  return "Other";
}

let last: { path: string; at: number } | null = null;

/** Record a page view. `landing` is true for the first view of a page load. */
export function trackPageview(rawPath: string, landing: boolean) {
  if (shouldSkip()) return;
  const path = normalizePath(rawPath);

  // React StrictMode runs effects twice in development; ignore the duplicate.
  const now = Date.now();
  if (last && last.path === path && now - last.at < 1000) return;
  last = { path, at: now };

  // Referrer and campaign tags only describe how the visit started.
  const params = landing ? new URLSearchParams(window.location.search) : null;
  let referrer: string | null = null;
  if (landing && document.referrer) {
    try {
      if (new URL(document.referrer).host !== window.location.host) referrer = document.referrer;
    } catch {
      referrer = null;
    }
  }

  rpc(
    "track_pageview",
    {
      p_path: path,
      p_referrer: referrer,
      p_utm_source: params?.get("utm_source") ?? null,
      p_utm_medium: params?.get("utm_medium") ?? null,
      p_utm_campaign: params?.get("utm_campaign") ?? null,
      p_device: deviceType(),
      p_browser: browserName(),
      p_os: osName(),
      p_screen_width: window.screen?.width ?? null
    },
    { keepalive: true }
  ).catch(() => {
    // Analytics must never break the page.
  });
}

type Vital = { name: string; value: number; rating?: string; navigationURL?: string };

export function trackVital(metric: Vital) {
  if (shouldSkip()) return;
  if (!["LCP", "INP", "CLS", "FCP", "TTFB"].includes(metric.name)) return;

  let path = window.location.pathname;
  if (metric.navigationURL) {
    try {
      path = new URL(metric.navigationURL, window.location.href).pathname;
    } catch {
      // keep current path
    }
  }

  rpc(
    "track_vital",
    {
      p_path: normalizePath(path),
      p_metric: metric.name,
      p_value: metric.value,
      p_rating: metric.rating ?? null,
      p_device: deviceType()
    },
    { keepalive: true }
  ).catch(() => {});
}
