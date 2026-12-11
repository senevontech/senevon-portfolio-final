import type { Metadata } from "next";
import { ContactButton } from "@/components/SiteModals";
import { metrics, pillars, process, services } from "@/lib/content";

export const metadata: Metadata = {
  title: "About",
  description:
    "Senevon blends design taste, software discipline, and practical consulting for companies that need momentum without losing polish."
};

export default function AboutPage() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">About</p>
          <h1>A compact team building sharp digital infrastructure.</h1>
          <p className="lead">
            Senevon blends design taste, software discipline, and practical consulting for companies that need momentum
            without losing polish.
          </p>
        </div>
      </section>

      <section className="section" aria-label="Senevon in numbers">
        <div className="container">
          <dl className="metrics">
            {metrics.map((m) => (
              <div key={m.label}>
                <dt className="metric__label">{m.label}</dt>
                <dd className="metric__value">{m.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="section" aria-labelledby="pillars-title">
        <div className="container">
          <header className="section__head">
            <p className="eyebrow">Pillars</p>
            <h2 id="pillars-title">A practical operating philosophy.</h2>
          </header>
          <div className="grid">
            {pillars.map((p) => (
              <article key={p.title} className="stack">
                <h3>{p.title}</h3>
                <p className="muted">{p.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="what-title">
        <div className="container">
          <header className="section__head">
            <p className="eyebrow">What we do</p>
            <h2 id="what-title">Three practices, one team.</h2>
          </header>
          <ul className="rows">
            {services.map((s) => (
              <li key={s.title} className="row">
                <h3>{s.title}</h3>
                <div className="row__body">
                  <p>{s.brief}</p>
                  <ul className="tags small muted">
                    {s.capabilities.map((c) => (
                      <li key={c.title}>{c.title}</li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section" aria-labelledby="process-title">
        <div className="container">
          <header className="section__head">
            <p className="eyebrow">How we work</p>
            <h2 id="process-title">From first signal to scale.</h2>
          </header>
          <ol className="grid plain-list">
            {process.map((step, i) => (
              <li key={step.title}>
                <span className="step__index mono muted">{String(i + 1).padStart(2, "0")}</span>
                <h3>{step.title}</h3>
                <p className="muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="cta-title">
        <div className="container stack">
          <h2 id="cta-title">Working on something? Let’s talk.</h2>
          <div className="actions" style={{ marginTop: "1.5rem" }}>
            <ContactButton className="button">Contact us</ContactButton>
          </div>
        </div>
      </section>
    </>
  );
}
