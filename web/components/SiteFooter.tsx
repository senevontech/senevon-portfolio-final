import Link from "next/link";
import { nav, site, socials } from "@/lib/content";
import { Logo } from "./Logo";
import { ContactButton } from "./SiteModals";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container site-footer__grid">
        <div>
          <Logo className="logo--footer" />
          <p className="muted">{site.tagline}</p>
        </div>

        <nav aria-label="Footer">
          <p className="eyebrow">Company</p>
          <ul className="plain-list">
            {nav.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
            <li>
              <ContactButton />
            </li>
            <li>
              <Link href="/privacy-policy/">Privacy Policy</Link>
            </li>
          </ul>
        </nav>

        <div>
          <p className="eyebrow">Follow</p>
          <ul className="plain-list">
            {socials.map((s) => (
              <li key={s.label}>
                <a href={s.href} target="_blank" rel="noopener noreferrer">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="container site-footer__base small muted">
        <p>
          © {year} {site.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
