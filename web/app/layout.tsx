import type { Metadata } from "next";
import { Geist, Geist_Mono, Onest } from "next/font/google";
import { site, socials } from "@/lib/content";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
// Onest: display type (hero and section titles, footer). Not preloaded: measured on a throttled
// phone profile, preloading it gave no gain and competed with the first render
const onest = Onest({ subsets: ["latin"], variable: "--font-onest", display: "swap", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} | ${site.tagline}`,
    template: `%s | ${site.name}`
  },
  description: site.description,
  alternates: { canonical: "./" },
  openGraph: {
    type: "website",
    siteName: site.name, // title and description: each page's own (sharing falls back to them)
    url: "./",
    images: [{ url: "/hero/blockup/poster-final-desktop.jpg", width: 1600, height: 900, alt: site.name }]
  },
  twitter: { card: "summary_large_image" }
};

// Structured data: who the site belongs to (search engines show it in results)
const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: site.name,
  url: site.url,
  logo: `${site.url}/logo/logo-dark.png`,
  description: site.description,
  email: site.careersEmail,
  sameAs: socials.map((s) => s.href)
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${onest.variable}`}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organization) }} />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
