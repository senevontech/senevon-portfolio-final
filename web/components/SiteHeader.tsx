import Link from "next/link";
import { nav } from "@/lib/content";
import { Logo } from "./Logo";
import { ContactButton } from "./SiteModals";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link href="/" className="site-logo">
          <Logo />
        </Link>
        <nav aria-label="Main" className="site-nav">
          {nav.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
          <ContactButton />
        </nav>
      </div>
    </header>
  );
}
