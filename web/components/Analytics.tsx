"use client";

import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { useEffect, useRef } from "react";
import { trackPageview, trackVital } from "@/lib/analytics";

// Stable reference, so vitals are not reported twice (see Next.js docs).
const reportVital = (metric: Parameters<typeof trackVital>[0]) => trackVital(metric);

export function Analytics() {
  const pathname = usePathname();
  const landing = useRef(true);

  useEffect(() => {
    trackPageview(pathname, landing.current);
    landing.current = false;
  }, [pathname]);

  useReportWebVitals(reportVital);

  return null;
}
