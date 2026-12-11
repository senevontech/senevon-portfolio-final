import type { Metadata } from "next";
import { ContactButton } from "@/components/SiteModals";
import { site } from "@/lib/content";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Senevon collects, uses, and protects personal information."
};

// DRAFT: written from what the site collects (contact form, job applications,
// cookieless usage statistics).
// Have it reviewed before launch, and add the registered entity name, address,
// and a dedicated privacy contact email once known.
const LAST_UPDATED = "10 December 2026";

export default function PrivacyPolicyPage() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">Legal</p>
          <h1>Privacy Policy</h1>
          <p className="muted small">Last updated: {LAST_UPDATED}</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <article className="prose">
            <p className="lead">
              This policy explains what information {site.name} collects through this website, why we collect it, and
              the choices you have. We collect only what we need to reply to messages, review job applications, and run
              our services.
            </p>

            <h2>1. Information we collect</h2>
            <p>
              <strong>When you contact us.</strong> If you use the contact form, we collect your name, email address,
              phone number (optional), your message, the page you sent it from, and basic browser information (user
              agent).
            </p>
            <p>
              <strong>When you apply for a role.</strong> If you apply for a job, we collect the details you send us,
              such as your name, contact details, the role you are applying for, your location, links to your portfolio,
              your resume, and anything else you choose to include.
            </p>
            <p>
              <strong>Usage statistics.</strong> When you visit, we record the page you viewed, the site that referred
              you, campaign tags in the link (such as utm_source), your device type, browser, operating system, screen
              width, approximate country, and page-speed measurements. To count unique visitors without cookies, our
              server combines your IP address and browser details with a random value that changes every day and keeps
              only a one-way hash of the result. We do not store your IP address, and the hash cannot be used to
              identify you or to link your visits across days.
            </p>
            <p>
              <strong>Automatically.</strong> Like most websites, our hosting providers may record standard technical
              logs (such as IP address, browser type, and pages requested) to keep the site secure and working.
            </p>

            <h2>2. How we use your information</h2>
            <ul>
              <li>To respond to your enquiry and discuss potential projects.</li>
              <li>To assess job applications and contact candidates.</li>
              <li>To maintain, secure, and improve this website.</li>
              <li>To meet legal obligations.</li>
            </ul>
            <p>We do not sell your personal information, and we do not use it for third-party advertising.</p>

            <h2>3. Where your information is stored</h2>
            <p>
              Form submissions and usage statistics are stored in a database hosted by Supabase. Resumes you upload
              are stored with Cloudinary, a file hosting provider. These providers may process data outside your
              country. They act on our instructions and are required to keep the data secure.
            </p>

            <h2>4. Cookies</h2>
            <p>
              This website does not use cookies or similar browser storage for visitors, and it does not use
              advertising or cross-site tracking. Our usage statistics work without them, as described above.
            </p>

            <h2>5. How long we keep it</h2>
            <p>
              We keep enquiries for as long as needed to respond and follow up on a conversation, and job applications
              for as long as needed to complete hiring for the role, unless you ask us to keep them for future
              openings. We then delete or anonymise them.
            </p>

            <h2>6. Your rights</h2>
            <p>
              Depending on where you live, including under India’s Digital Personal Data Protection Act, 2023, you may
              have the right to access, correct, or delete the personal information we hold about you, and to withdraw
              consent you have given. To make a request, contact us using the details below.
            </p>

            <h2>7. Security</h2>
            <p>
              We use reasonable technical and organisational measures to protect your information. No method of
              transmission or storage is completely secure, but we work to keep your data safe.
            </p>

            <h2>8. Children</h2>
            <p>
              This website is not directed at children, and we do not knowingly collect personal information from
              children.
            </p>

            <h2>9. Changes to this policy</h2>
            <p>
              We may update this policy from time to time. The date at the top of this page shows when it was last
              changed.
            </p>

            <h2>10. Contact</h2>
            <p>
              For questions about this policy or your data, <ContactButton>send us a message</ContactButton>. For
              questions about a job application, email <a href={`mailto:${site.careersEmail}`}>{site.careersEmail}</a>.
            </p>
          </article>
        </div>
      </section>
    </>
  );
}
