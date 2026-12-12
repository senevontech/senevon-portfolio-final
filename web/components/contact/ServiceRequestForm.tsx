"use client";

import { useId, useState } from "react";
import { socials } from "@/lib/content";
import { formErrorMessage } from "@/lib/formErrors";
import { rpc } from "@/lib/supabase/rpc";

/*
 * Service request form ("Start a project"). Sends through the existing backend: the public
 * submit_contact() function, which validates, rate-limits and stores the request in
 * contact_messages, where the admin's Submissions view lists it. The request's choices are
 * written into the message as labelled lines (the admin shows messages with their line
 * breaks), and the source says "service request", so these stand apart from other messages.
 */

const SERVICES = ["Web design", "UI / UX design", "Product design", "Web app", "Branding", "Something else"];
const BUDGETS = ["Under $5k", "$5k – 15k", "$15k – 50k", "$50k+", "Not sure yet"];
const DETAILS_MAX = 3000;

type Status = "idle" | "sending" | "sent";

export function ServiceRequestForm() {
  const id = useId();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [service, setService] = useState("");
  const [details, setDetails] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();

    // Honeypot: real people never see or fill this field.
    if (value("website")) {
      setStatus("sent");
      return;
    }
    if (!value("service")) {
      setError("Please choose what you need.");
      return;
    }

    const company = value("company");
    const message = [
      `Service request: ${value("service")}`,
      `Budget: ${value("budget") || "Not given"}`,
      `Company: ${company || "Not given"}`,
      "",
      value("details")
    ].join("\n");

    setError(null);
    setStatus("sending");
    try {
      await rpc("submit_contact", {
        p_name: value("name"),
        p_email: value("email"),
        p_phone: value("phone") || null,
        p_message: message,
        p_source: `${window.location.pathname} (service request)`
      });
      setStatus("sent");
    } catch (err) {
      setError(formErrorMessage(err, "contact"));
      setStatus("idle");
    }
  }

  return (
    <div className="req">
      <div className="req__intro">
        <p className="req__eyebrow">Start a project</p>
        <h2 id={`${id}-title`} className="req__title">
          Let&rsquo;s make something worth using.
        </h2>
        <p className="req__lede">
          Tell us what you need designed or built. We read every request and reply personally.
        </p>
        <figure className="req__art" aria-hidden="true">
          {/* a designer's pen tool at work: a frame, a curve with its handles, a cursor */}
          <svg viewBox="0 0 440 140" preserveAspectRatio="xMinYMid meet">
            <rect className="draw" pathLength={1} x="2" y="12" width="112" height="72" rx="5" strokeWidth="1.5" />
            <path className="draw d2" pathLength={1} d="M16 34h56M16 48h82M16 62h40" strokeWidth="1.5" />
            <text className="pop d4" x="2" y="108">
              1440 × 900
            </text>
            <path className="draw d2" pathLength={1} d="M148 118 C 212 6, 300 150, 432 30" strokeWidth="2.25" />
            <path className="draw d3" pathLength={1} d="M148 118 L206 12 M432 30 L334 132" strokeWidth="1" opacity="0.55" />
            <circle className="pop d4" cx="206" cy="12" r="5" fill="#ff6a1a" strokeWidth="1.5" />
            <circle className="pop d4" cx="334" cy="132" r="5" fill="#ff6a1a" strokeWidth="1.5" />
            <rect className="pop d4" x="142" y="112" width="12" height="12" fill="#0d0d0c" stroke="none" />
            <rect className="pop d4" x="426" y="24" width="12" height="12" fill="#0d0d0c" stroke="none" />
            <g className="cursor d5">
              <path d="M346 112 l0 22 l6 -5.5 l4 9 l4 -1.8 l-4 -9 l7.8 0 z" fill="#0d0d0c" strokeWidth="1" />
            </g>
          </svg>
        </figure>
        <p className="req__alt">
          Prefer to talk first? Find us on{" "}
          {socials
            .filter((s) => s.label === "LinkedIn" || s.label === "Instagram")
            .map((s, i) => (
              <span key={s.label}>
                {i > 0 && " or "}
                <a href={s.href} target="_blank" rel="noopener">
                  {s.label}
                </a>
              </span>
            ))}
          .
        </p>
      </div>

      {status === "sent" ? (
        <div className="req__done" role="status">
          <svg className="req__check" viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="24" />
            <path d="M15 27 l7 7 l15 -16" />
          </svg>
          <p className="req__done-title">Request received.</p>
          <p className="req__done-text">Thank you. We&rsquo;ll be in touch about your project shortly.</p>
        </div>
      ) : (
        <form className="req__form" onSubmit={onSubmit} aria-labelledby={`${id}-title`}>
          <fieldset className="req__group">
            <legend className="req__legend">What do you need?</legend>
            <div className="req__chips">
              {SERVICES.map((s) => (
                <label key={s} className="req__chip">
                  <input
                    type="radio"
                    name="service"
                    value={s}
                    required
                    checked={service === s}
                    onChange={() => setService(s)}
                  />
                  <span>{s}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="req__group">
            <legend className="req__legend">
              Budget <span className="req__opt">(optional)</span>
            </legend>
            <div className="req__chips">
              {BUDGETS.map((b) => (
                <label key={b} className="req__chip req__chip--small">
                  <input type="radio" name="budget" value={b} />
                  <span>{b}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="req__row">
            <label className="req__field">
              <span className="req__label">Name</span>
              <input name="name" autoComplete="name" required maxLength={120} />
              <i aria-hidden="true" />
            </label>
            <label className="req__field">
              <span className="req__label">Email</span>
              <input name="email" type="email" autoComplete="email" required maxLength={254} />
              <i aria-hidden="true" />
            </label>
          </div>
          <div className="req__row">
            <label className="req__field">
              <span className="req__label">
                Company <span className="req__opt">(optional)</span>
              </span>
              <input name="company" autoComplete="organization" maxLength={120} />
              <i aria-hidden="true" />
            </label>
            <label className="req__field">
              <span className="req__label">
                Phone <span className="req__opt">(optional)</span>
              </span>
              <input name="phone" type="tel" autoComplete="tel" maxLength={40} />
              <i aria-hidden="true" />
            </label>
          </div>
          <label className="req__field">
            <span className="req__label">
              Project details
              <span className="req__count" aria-hidden="true">
                {details.length}/{DETAILS_MAX}
              </span>
            </span>
            <textarea
              name="details"
              rows={3}
              required
              maxLength={DETAILS_MAX}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Goals, scope, timeline, links to anything we should see."
            />
            <i aria-hidden="true" />
          </label>
          <label className="honeypot" aria-hidden="true">
            Website
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>

          {error && (
            <p role="alert" className="req__error">
              {error}
            </p>
          )}

          <div className="req__actions">
            <button type="submit" className="req__submit" disabled={status === "sending"}>
              <span>{status === "sending" ? "Sending" : "Send request"}</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12h15M13 5l7 7-7 7" />
              </svg>
            </button>
            <p className="req__legal">
              By sending this form you agree to our <a href="/privacy-policy/">Privacy Policy</a>.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
