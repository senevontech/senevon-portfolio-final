import { BlockupHero } from "@/components/hero/BlockupHero";
import { BuildReel } from "@/components/reel/BuildReel";
import { StudioReveal } from "@/components/studio/StudioReveal";
import { LightBeams } from "@/components/beams/LightBeams";
import { ContactButton } from "@/components/SiteModals";
import { faqs, metrics, process, products, services } from "@/lib/content";

export default function HomePage() {
  return (
    <>
      {/* Hero: real-time 3D, a block assembling itself as you scroll (see components/hero/BlockupHero) */}
      <BlockupHero />

      {/* What we build: eight video cards on OLED black (see components/reel) */}
      <BuildReel />

      {/* Senevon Studio: the games brand, in electric lime (see components/studio) */}
      <StudioReveal />

      {/* Light beams: seven orange beams rise from the floor on black (see components/beams) */}
      <LightBeams />

      {/* Services */}
      <section className="section" aria-labelledby="services-title">
        <div className="container">
          <header className="section__head">
            <p className="eyebrow">Services</p>
            <h2 id="services-title">Design, engineering, and strategy in one calm operating system.</h2>
          </header>
          <div className="grid">
            {services.map((service) => (
              <article key={service.title} className="stack">
                <h3>{service.title}</h3>
                <p className="muted">{service.summary}</p>
                <ul className="plain-list small">
                  {service.capabilities.map((c) => (
                    <li key={c.title}>{c.title}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Products */}
      <section className="section" aria-labelledby="products-title">
        <div className="container">
          <header className="section__head">
            <p className="eyebrow">Products</p>
            <h2 id="products-title">A growing lab of practical systems.</h2>
          </header>
          <ul className="rows">
            {products.map((product) => (
              <li key={product.title} className="row">
                <p className="eyebrow">{product.category}</p>
                <div className="row__body">
                  <h3>{product.title}</h3>
                  <p className="muted">{product.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Process */}
      <section className="section" aria-labelledby="process-title">
        <div className="container">
          <header className="section__head">
            <p className="eyebrow">Process</p>
            <h2 id="process-title">Four moves. Fewer surprises.</h2>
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

      {/* Metrics */}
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

      {/* FAQ */}
      <section className="section" aria-labelledby="faq-title">
        <div className="container">
          <header className="section__head">
            <p className="eyebrow">FAQ</p>
            <h2 id="faq-title">Questions we hear often.</h2>
          </header>
          <dl className="faq">
            {faqs.map((f) => (
              <div key={f.question}>
                <dt>{f.question}</dt>
                <dd>{f.answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Call to action */}
      <section className="section" aria-labelledby="cta-title">
        <div className="container stack">
          <p className="eyebrow">Start</p>
          <h2 id="cta-title">Tell us what you want to ship.</h2>
          <p className="lead">Bring the brief. We will shape the system.</p>
          <div className="actions" style={{ marginTop: "1.5rem" }}>
            <ContactButton className="button">Contact us</ContactButton>
          </div>
        </div>
      </section>
    </>
  );
}
