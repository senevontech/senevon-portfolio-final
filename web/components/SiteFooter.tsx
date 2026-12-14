import Link from "next/link";
import type { CSSProperties } from "react";
import { nav, site, socials } from "@/lib/content";
import { BackToTop } from "./BackToTop";
import { Logo } from "./Logo";
import { ContactButton } from "./SiteModals";
import "./footer.css";

/*
 * Site footer, on the brand orange: the logo (dark lettering) and the tagline large in Onest,
 * two short link columns, then the name as a giant black wordmark across the full width,
 * and a base line. On the home page its parts rise in as they scroll into view (ScrollFX: the
 * wordmark letter by letter); elsewhere it simply shows.
 */
const WORD = "Senevon";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="ft" data-theme="orange">
      <div className="container ft__inner">
        <div className="ft__top">
          <div className="ft__brand" data-reveal>
            <Logo tone="light" className="logo--footer" />
            <p className="ft__tagline">{site.tagline}</p>
          </div>

          <nav className="ft__col" aria-label="Footer" data-reveal style={{ "--d": "80ms" } as CSSProperties}>
            <p className="ft__label">Company</p>
            <ul>
              {nav.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="ft__link">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <ContactButton className="ft__link">Contact</ContactButton>
              </li>
              <li>
                <Link href="/privacy-policy/" className="ft__link">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms/" className="ft__link">
                  Terms of Use
                </Link>
              </li>
            </ul>
          </nav>

          <div className="ft__col" data-reveal style={{ "--d": "160ms" } as CSSProperties}>
            <p className="ft__label">Follow</p>
            <ul>
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" className="ft__link ft__link--out">
                    {s.label}
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M7 17 17 7M9 7h8v8" />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* the name, across the full width: letters rise in one after another */}
        <p className="ft__word" data-reveal aria-hidden="true">
          {WORD.split("").map((ch, i) => (
            <span key={i} className="ft__char">
              <span style={{ "--i": i } as CSSProperties}>{ch}</span>
            </span>
          ))}
        </p>

        <div className="ft__base">
          <p>
            © {year} {site.name}. All rights reserved.
          </p>
          <BackToTop className="ft__top-link" />
        </div>
      </div>
    </footer>
  );
}
