import type { MetadataRoute } from "next";
import { site } from "@/lib/content";

export const dynamic = "force-static"; // written into the static export

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin/", "/3dtest/"] },
    sitemap: `${site.url}/sitemap.xml`
  };
}
