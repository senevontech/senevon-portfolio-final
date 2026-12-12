"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { nav, socials } from "@/lib/content";
import { lockScroll, onSmoothScroll } from "@/lib/smoothScroll";
import { watchLayout } from "@/lib/watchLayout";
import { Logo } from "./Logo";
import { ContactButton } from "./SiteModals";
import "./header.css";

/*
 * Site header: fixed, transparent, minimal.
 *   - Follows the section under it: every section names its theme (data-theme: dark, light,
 *     orange, lime; sections whose colour changes while they play update it as they go), and
 *     the logo and links take the matching ink. No attribute: light.
 *   - Hides while scrolling down, comes back as soon as you scroll up (always shown near the
 *     top of the page and while the menu is open).
 *   - Phones: a hamburger opening a full-screen menu (Esc or a link closes it; the page
 *     doesn't scroll behind it).
 */
type Theme = "dark" | "light" | "orange" | "lime";

export function SiteHeader() {
  const ref = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const [theme, setTheme] = useState<Theme>("light");
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);

  // theme of the section under the header, and hide-on-scroll-down
  useEffect(() => {
    const header = ref.current;
    if (!header) return;
    let raf = 0;
    let lastY = window.scrollY;
    let hiddenNow = false;
    let themeNow: Theme | null = null;

    // where each themed section sits (measured on load and resize, never while scrolling);
    // on scroll only the scroll position is compared and the section's data-theme read
    // (sections that change colour while pinned update that attribute themselves)
    let zones: { el: HTMLElement; top: number; bottom: number }[] = [];
    const measure = () => {
      zones = [...document.querySelectorAll<HTMLElement>("[data-theme]")]
        .filter((el) => !header.contains(el) && !el.parentElement?.closest("[data-theme]"))
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { el, top: r.top + window.scrollY, bottom: r.bottom + window.scrollY };
        });
    };
    const readTheme = () => {
      raf = 0;
      const y = window.scrollY + 36; // the middle of the header bar
      let t: Theme = "light";
      for (const z of zones) {
        if (y >= z.top && y < z.bottom) {
          t = (z.el.dataset.theme as Theme) || "light";
          break;
        }
      }
      if (t !== themeNow) setTheme((themeNow = t));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(readTheme);
    };
    const onScroll = (y: number) => {
      const dy = y - lastY;
      if (Math.abs(dy) > 4) {
        const hide = dy > 0 && y > 120;
        if (hide !== hiddenNow) setHidden((hiddenNow = hide));
        lastY = y;
      }
      schedule();
    };

    measure();
    readTheme();
    const off = onSmoothScroll(onScroll);
    const unwatch = watchLayout([document.body], () => {
      measure();
      schedule();
    });
    // sections that change colour while pinned update their data-theme without scrolling
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      cancelAnimationFrame(raf);
      off();
      unwatch();
      mo.disconnect();
    };
  }, [pathname]);

  // the menu: close on navigation and Esc; the page stays put behind it
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    lockScroll(true);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      lockScroll(false);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // light lettering over dark sections and on the (dark) open menu; dark lettering elsewhere
  const surface = open || theme === "dark" ? "dark" : "light";

  return (
    <header
      ref={ref}
      className="hd"
      data-theme-ink={open ? "menu" : theme}
      data-hidden={hidden && !open ? "" : undefined}
      data-open={open ? "" : undefined}
    >
      <div className="container hd__inner">
        <Link href="/" className="hd__logo" aria-label="Senevon, home">
          <Logo tone={surface} />
        </Link>

        <nav aria-label="Main" className="hd__nav">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="hd__link">
              {item.label}
            </Link>
          ))}
          <ContactButton className="hd__link">Contact</ContactButton>
        </nav>

        <button
          type="button"
          className="hd__burger"
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          <span />
          <span />
        </button>
      </div>

      {/* phones: full-screen menu */}
      <div id="site-menu" className="hd__menu" hidden={!open}>
        <nav aria-label="Menu" className="hd__menu-nav">
          <Link href="/" className="hd__menu-link" style={{ "--i": 0 } as React.CSSProperties} onClick={() => setOpen(false)}>
            Home
          </Link>
          {nav.map((item, i) => (
            <Link
              key={item.href}
              href={item.href}
              className="hd__menu-link"
              style={{ "--i": i + 1 } as React.CSSProperties}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <span style={{ "--i": nav.length + 1 } as React.CSSProperties} className="hd__menu-item" onClick={() => setOpen(false)}>
            <ContactButton className="hd__menu-link">Contact</ContactButton>
          </span>
        </nav>
        <ul className="hd__menu-social">
          {socials.map((s) => (
            <li key={s.label}>
              <a href={s.href} target="_blank" rel="noopener noreferrer">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}
