"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ServiceRequestForm } from "@/components/contact/ServiceRequestForm";
import { metrics } from "@/lib/content";
import { watchLayout } from "@/lib/watchLayout";
import "./numbers.css";
import "@/components/contact/contact.css";

/*
 * Senevon in numbers, then "Start a project". One pinned stage on true black; the scroll
 * position plays (scrubbed, so scrolling back reverses it):
 *   1. the screen stays fully black;
 *   2. the figures appear one after another (Onest, orange at 50% opacity): each fades in
 *      and rises while it counts up from zero, its label with it;
 *   3. the numbers stay in place while the contact form flies in, with the motion of the
 *      video cards: a small rounded square pops up at the bottom, then rises to the centre
 *      while its clip opens into the full card; the numbers behind blur (10px) and dim;
 *   4. the form's text and fields rise in; the form holds for a while so it can be used
 *      (while a field has focus, scrolling can't fade it away: a phone keyboard moves the
 *      page);
 *   5. the text and fields go, leaving the empty orange card, which then grows to cover the
 *      screen while its colour turns smoothly to the page's white, the background of the next
 *      section, so the page carries straight on.
 * Smoothness: the drawn progress eases toward the scroll position (frame-rate independent);
 * only opacity, transform, clip-path and the figures' text change; layout is measured on
 * resize. The blur is a fixed backdrop that only fades. Reduced motion, short screens and
 * no JavaScript: the figures, then the form, in the page.
 */

// Timeline in screen-heights of scroll (svh); RUN_SVH must match the CSS height
const RUN_SVH = 350;
const BLACK = 22; // the screen stays black this long
const REVEAL = 30; // each figure's fade, rise and count
const STAGGER = 20; // between figures (the last is in by about 112)
const POP = [126, 138] as const; // the form's square pops up at the bottom
const RISE = [140, 190] as const; // rises to the centre, its clip opening into the card
const BLUR = [138, 180] as const; // the numbers behind blur and dim
const FORM_IN = [186, 198] as const; // text and fields rise in
const FORM_OUT = [270, 284] as const; // ...and go again
const FILL = [288, 336] as const; // the empty card grows to cover the screen
const WHITEN = [296, 340] as const; // ...turning from orange to the page's white as it goes
const SMOOTH_MS = 90;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (u: number, [a, b]: readonly [number, number]) => clamp01((u - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/** "96.9%" -> 96.9, one decimal, suffix "%"; "18+" -> 18, "+"; "21d" -> 21, "d" */
function parse(value: string) {
  const m = value.match(/^([^\d]*)([\d.]+)(.*)$/);
  if (!m) return { prefix: "", num: 0, decimals: 0, suffix: value };
  const decimals = m[2].includes(".") ? m[2].split(".")[1].length : 0;
  return { prefix: m[1], num: parseFloat(m[2]), decimals, suffix: m[3] };
}

export function NumbersSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDListElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 540px)");
    const update = () => setPinned(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const pin = pinRef.current;
    const list = listRef.current;
    const backdrop = backdropRef.current;
    const card = cardRef.current;
    const bg = bgRef.current;
    const paper = paperRef.current;
    const content = contentRef.current;
    if (!section || !pin || !list || !backdrop || !card || !bg || !paper || !content) return;
    const items = [...list.querySelectorAll<HTMLElement>(".numbers__item")];
    const figures = items.map((it) => it.querySelector<HTMLElement>(".numbers__value")!);
    const parsed = metrics.map((m) => parse(m.value));

    const clearAll = () => {
      items.forEach((it, i) => {
        it.style.opacity = it.style.transform = "";
        figures[i].textContent = metrics[i].value;
      });
      backdrop.style.opacity = backdrop.style.visibility = "";
      card.style.transform = card.style.clipPath = card.style.visibility = "";
      bg.style.transform = paper.style.opacity = "";
      content.style.opacity = content.style.pointerEvents = "";
      delete content.dataset.in;
      content.inert = false;
    };
    if (!pinned) {
      clearAll();
      return;
    }

    // ---- layout, cached
    let sectionTop = 0;
    let run = 1;
    let W = 1;
    let H = 1;
    let cw = 1; // the card at full size
    let ch = 1;
    let cube = 64;
    let fromY = 0; // the square's start, relative to the card's centre
    const last: string[] = items.map(() => "");
    let lastCard = "";
    const measure = () => {
      W = pin.clientWidth;
      H = pin.clientHeight;
      cw = card.offsetWidth;
      ch = card.offsetHeight;
      cube = Math.round(Math.min(72, Math.max(44, Math.min(W, H) * 0.075)));
      const cubeY = H - Math.max(28, H * 0.07) - cube / 2;
      fromY = cubeY - H / 2; // the card is centred on the stage
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      run = Math.max(1, section.offsetHeight - window.innerHeight);
      last.fill("");
      lastCard = "";
    };

    // while a field has focus, keep the form on screen whatever the scroll does
    const focused = () => card.contains(document.activeElement);

    const draw = (p: number) => {
      let u = p * RUN_SVH;
      if (focused()) u = Math.min(Math.max(u, FORM_IN[1]), FORM_OUT[0]);

      // the figures
      for (let i = 0; i < items.length; i++) {
        const e = easeOut(clamp01((u - (BLACK + i * STAGGER)) / REVEAL));
        const key = e.toFixed(4);
        if (key === last[i]) continue;
        last[i] = key;
        items[i].style.opacity = key;
        items[i].style.transform = e >= 1 ? "" : `translate3d(0, ${((1 - e) * 48).toFixed(1)}px, 0)`;
        const { prefix, num, decimals, suffix } = parsed[i];
        figures[i].textContent = `${prefix}${(num * e).toFixed(decimals)}${suffix}`;
      }

      // the form
      const a = span(u, POP);
      const b = span(u, RISE);
      const bl = easeInOut(span(u, BLUR));
      const fi = span(u, FORM_IN);
      const fo = span(u, FORM_OUT);
      const fill = easeInOut(span(u, FILL));
      const white = easeInOut(span(u, WHITEN));
      const key = `${a.toFixed(4)}|${b.toFixed(4)}|${bl.toFixed(3)}|${fi.toFixed(3)}|${fo.toFixed(3)}|${fill.toFixed(4)}|${white.toFixed(3)}`;
      if (key === lastCard) return;
      lastCard = key;

      backdrop.style.visibility = bl > 0 ? "visible" : "";
      backdrop.style.opacity = bl.toFixed(3);

      if (a <= 0) {
        card.style.visibility = "";
      } else {
        card.style.visibility = "visible"; // the stylesheet keeps it hidden until it appears
        if (b >= 1) {
          card.style.transform = card.style.clipPath = "";
        } else {
          // square -> card: rises to the centre, scales up, its clip opens to the full card
          const e = easeInOut(b);
          const side = cube * (b > 0 ? 1 : easeOutBack(a));
          const scale = lerp(0.62, 1, e);
          const hw = lerp(side / (2 * scale), cw / 2, e);
          const hh = lerp(side / (2 * scale), ch / 2, e);
          const radius = lerp((side * 0.26) / scale, 0, easeOut(b));
          card.style.transform = `translate3d(0, ${(fromY * (1 - e)).toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
          card.style.clipPath = `inset(${(ch / 2 - hh).toFixed(1)}px ${(cw / 2 - hw).toFixed(1)}px round ${radius.toFixed(1)}px)`;
        }
      }
      // the empty card grows to cover the screen (only its paper scales: nothing to distort)
      bg.style.transform =
        fill > 0 ? `scale(${lerp(1, (W + 4) / cw, fill).toFixed(4)}, ${lerp(1, (H + 4) / ch, fill).toFixed(4)})` : "";
      // ...and turns from orange to white: a white layer on the orange fades in (opacity only)
      paper.style.opacity = white > 0 ? white.toFixed(3) : "";
      // the header's ink: the card's colour once it reaches the top of the screen
      const cardTop = H / 2 - (ch / 2) * (fill > 0 ? lerp(1, (H + 4) / ch, fill) : b >= 1 ? 1 : 0);
      // (switches once the card's edge has passed the middle of the header's logo)
      const themeNow = b >= 1 && cardTop < 28 ? (white >= 0.5 ? "light" : "orange") : "dark";
      if (section.dataset.theme !== themeNow) section.dataset.theme = themeNow;

      // text and fields: in, hold, out
      const shown = b >= 1 ? fi * (1 - fo) : 0;
      content.style.opacity = shown.toFixed(3);
      const live = shown > 0.6;
      content.style.pointerEvents = live ? "auto" : "none";
      content.inert = !live;
      if (live && fo <= 0) content.dataset.in = "";
      else if (!live) delete content.dataset.in;
    };

    let target = 0;
    let current = 0;
    let raf = 0;
    let lastTime = 0;
    const readTarget = () => clamp01((window.scrollY - sectionTop) / run);
    const tick = (now: number) => {
      const dt = Math.min(64, now - lastTime || 16);
      lastTime = now;
      current += (target - current) * (1 - Math.exp(-dt / SMOOTH_MS));
      if (Math.abs(target - current) < 0.0003) current = target;
      draw(current);
      raf = current === target ? 0 : requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    const onScroll = () => {
      target = readTarget();
      kick();
    };
    // after a field loses focus, catch up with the scroll (once focus has actually moved)
    const onFocusChange = () =>
      setTimeout(() => {
        lastCard = "";
        draw(current);
        kick();
      }, 0);
    const onResize = () => {
      measure();
      target = current = readTarget();
      draw(current);
    };

    measure();
    target = current = readTarget();
    draw(current);
    window.addEventListener("scroll", onScroll, { passive: true });
    card.addEventListener("focusout", onFocusChange);
    const unwatch = watchLayout([section, card], onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      card.removeEventListener("focusout", onFocusChange);
      unwatch();
      clearAll();
    };
  }, [pinned]);

  return (
    <section
      ref={sectionRef}
      id="contact"
      className="numbers"
      data-theme="dark"
      data-pinned={pinned ? "" : undefined}
      style={{ ["--numbers-run" as string]: `${RUN_SVH}svh` }}
      aria-label="Senevon in numbers, and start a project"
    >
      <div ref={pinRef} className="numbers__pin">
        <div className="container numbers__inner">
          <dl ref={listRef} className="numbers__list">
            {metrics.map((m) => (
              <div key={m.label} className="numbers__item">
                {/* the label is the term; the figure its value (read in that order) */}
                <dt className="numbers__label">{m.label}</dt>
                <dd className="numbers__value">{m.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div ref={backdropRef} className="contact__backdrop" aria-hidden="true" />
        <div ref={cardRef} className="contact__card">
          <div ref={bgRef} className="contact__bg" aria-hidden="true">
            <div ref={paperRef} className="contact__paper" />
          </div>
          <div ref={contentRef} className="contact__content">
            <ServiceRequestForm />
          </div>
        </div>
      </div>
    </section>
  );
}
