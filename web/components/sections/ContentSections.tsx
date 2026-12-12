import type { CSSProperties } from "react";
import { faqs, process, products, services } from "@/lib/content";
import { BigTitle } from "./BigTitle";
import { ScrollFX } from "./ScrollFX";
import { StartProjectButton } from "./StartProjectButton";
import "./sections.css";

/*
 * The page's content sections after "Start a project": Services, Products, Process, FAQ and
 * the closing call. One system, kept compact: light paper, short oversized Onest titles in
 * orange at 40% opacity (-1px letter spacing), hairline rules, and motion on scroll (ScrollFX):
 * titles rise word by word, rows and cards rise in turn, the process line fills as you go.
 */

const delay = (i: number) => ({ "--d": `${i * 70}ms` }) as CSSProperties;

export function ContentSections() {
  return (
    <div className="sx" data-theme="light">
      {/* ------------------------------------------------------------------ Services */}
      <section className="sx-section" aria-labelledby="services-title">
        <div className="container sx-inner">
          <header className="sx-head">
            <div data-drift="0.06">
              <BigTitle id="services-title" text="What we do." />
            </div>
          </header>

          <ol className="sx-services">
            {services.map((s, i) => (
              <li key={s.title} className="sx-service" data-reveal style={delay(i)}>
                <span className="sx-service__index">{String(i + 1).padStart(2, "0")}</span>
                <div className="sx-service__main">
                  <h3 className="sx-service__title">{s.title}</h3>
                  <p className="sx-service__summary">{s.summary}</p>
                </div>
                <ul className="sx-tags">
                  {s.capabilities.map((c) => (
                    <li key={c.title}>
                      {c.title}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------------ Products */}
      <section className="sx-section" aria-labelledby="products-title">
        <div className="container sx-inner">
          <header className="sx-head">
            <div data-drift="0.06">
              <BigTitle id="products-title" text="What we’ve built." />
            </div>
          </header>

          <ul className="sx-products">
            {products.map((p, i) => (
              <li key={p.title} className="sx-product" data-reveal style={delay(i % 3)}>
                <h3 className="sx-product__title">{p.title}</h3>
                <p className="sx-product__text">{p.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------------ Process */}
      <section className="sx-section" aria-labelledby="process-title">
        <div className="container sx-inner">
          <header className="sx-head">
            <div data-drift="0.06">
              <BigTitle id="process-title" text="How we work." />
            </div>
          </header>

          <div className="sx-process">
            {/* fills as the steps scroll through the screen */}
            <div className="sx-process__track" data-progress aria-hidden="true">
              <span />
            </div>
            <ol className="sx-steps">
              {process.map((step, i) => (
                <li key={step.title} className="sx-step" data-reveal style={delay(i)}>
                  <span className="sx-step__num">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="sx-step__title">{step.title}</h3>
                  <p className="sx-step__text">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ FAQ */}
      <section className="sx-section" aria-labelledby="faq-title">
        <div className="container sx-inner sx-faq-wrap">
          <header className="sx-head sx-head--side">
            <BigTitle id="faq-title" text="FAQ." />
          </header>

          <div className="sx-faq">
            {faqs.map((f, i) => (
              <details key={f.question} className="sx-q" data-reveal style={delay(i)}>
                <summary>
                  <span>{f.question}</span>
                  <i aria-hidden="true" />
                </summary>
                <p>{f.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ Closing call */}
      <section className="sx-section sx-cta" aria-labelledby="cta-title">
        <div className="container sx-inner">
          <BigTitle id="cta-title" className="sx-title--xl" text="Have a project in mind?" />
          <div className="sx-cta__row" data-reveal>
            <StartProjectButton className="sx-button">
              <span>Start a project</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12h15M13 5l7 7-7 7" />
              </svg>
            </StartProjectButton>
          </div>
        </div>
      </section>

      <ScrollFX />
    </div>
  );
}
