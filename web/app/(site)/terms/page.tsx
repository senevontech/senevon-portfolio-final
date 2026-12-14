import type { Metadata } from "next";
import { ContactButton } from "@/components/SiteModals";
import { site } from "@/lib/content";

export const metadata: Metadata = {
  title: "Terms of Use",
  description: "The terms that govern use of the Senevon website."
};

const LAST_UPDATED = "14 December 2026";

export default function TermsPage() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">Legal</p>
          <h1>Terms of Use</h1>
          <p className="muted small">Last updated: {LAST_UPDATED}</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <article className="prose">
            <p className="lead">
              These terms govern your use of this website. By browsing it or submitting any form on it, you agree to
              them. If you do not agree, please do not use the site.
            </p>

            <h2>1. Purpose of this site</h2>
            <p>
              This site describes {site.name}&apos;s services, products, and open roles, and lets you send enquiries
              and job applications. It is informational and does not itself deliver any software or service.
            </p>

            <h2>2. No agreement from a form</h2>
            <p>
              Submitting a form starts a conversation, not a contract. A service engagement only begins once both
              sides agree to a written proposal, scope, and commercial terms.
            </p>

            <h2>3. Intellectual property</h2>
            <p>
              The {site.name} name, logo, site content, and design are owned by {site.name} and may not be copied,
              republished, or reused without written permission.
            </p>

            <h2>4. Accuracy of information</h2>
            <p>
              We keep service descriptions, metrics, and open roles up to date as best we can, but availability,
              pricing, and timelines depend on current capacity and are confirmed only in a signed proposal.
            </p>

            <h2>5. Third-party links</h2>
            <p>
              This site links to external profiles and to {site.name}&apos;s other properties, such as our social
              accounts and games.senevon.in. We are not responsible for the content or practices of those external
              sites.
            </p>

            <h2>6. Limitation of liability</h2>
            <p>
              This website and its content are provided as is. {site.name} is not liable for any indirect or
              incidental loss arising from your use of this site.
            </p>

            <h2>7. Governing law</h2>
            <p>These terms are governed by the laws of India.</p>

            <h2>8. Changes to these terms</h2>
            <p>
              We may update these terms as the site and our services evolve. The date at the top of this page shows
              when it was last changed.
            </p>

            <h2>9. Contact</h2>
            <p>
              For questions about these terms, <ContactButton>send us a message</ContactButton>.
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
