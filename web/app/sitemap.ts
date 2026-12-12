import type { MetadataRoute } from "next";
import { site } from "@/lib/content";

export const dynamic = "force-static"; // written into the static export

// The public pages (admin and the 3D test page are left out)
const pages = [
  { path: "/", priority: 1 },
  { path: "/about/", priority: 0.8 },
  { path: "/careers/", priority: 0.8 },
  { path: "/privacy-policy/", priority: 0.3 }
];

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.map((p) => ({ url: `${site.url}${p.path}`, priority: p.priority }));
}
