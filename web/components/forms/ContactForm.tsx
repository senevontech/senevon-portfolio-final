"use client";

import { useState } from "react";
import { formErrorMessage } from "@/lib/formErrors";
import { rpc } from "@/lib/supabase/rpc";

type Status = "idle" | "sending" | "sent";

export function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();

    // Honeypot: real people never see or fill this field.
    if (value("website")) {
      setStatus("sent");
      return;
    }

    setError(null);
    setStatus("sending");
    try {
      await rpc("submit_contact", {
        p_name: value("name"),
        p_email: value("email"),
        p_phone: value("phone") || null,
        p_message: value("message"),
        p_source: window.location.pathname
      });
      setStatus("sent");
    } catch (err) {
      setError(formErrorMessage(err, "contact"));
      setStatus("idle");
    }
  }

  if (status === "sent") {
    return (
      <div role="status">
        <p className="eyebrow">Message sent</p>
        <h2 id="dialog-title" className="h3">
          Thank you. We will get back to you shortly.
        </h2>
      </div>
    );
  }

  return (
    <>
      <p className="eyebrow">Contact</p>
      <h2 id="dialog-title" className="h3">
        Tell us what you want to ship.
      </h2>
      <p className="muted">General messages, partnerships, project starts, or follow-ups.</p>

      <form className="form" onSubmit={onSubmit}>
        <label className="field">
          <span>Name</span>
          <input name="name" autoComplete="name" required maxLength={120} />
        </label>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" required maxLength={254} />
        </label>
        <label className="field">
          <span>
            Phone <span className="muted">(optional)</span>
          </span>
          <input name="phone" type="tel" autoComplete="tel" maxLength={40} />
        </label>
        <label className="field">
          <span>Message</span>
          <textarea name="message" rows={5} required maxLength={5000} />
        </label>
        <label className="honeypot" aria-hidden="true">
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>

        {error && (
          <p role="alert" className="form__error">
            {error}
          </p>
        )}

        <button type="submit" className="button" disabled={status === "sending"}>
          {status === "sending" ? "Sending…" : "Send message"}
        </button>
        <p className="small muted">
          By sending this form you agree to our <a href="/privacy-policy/">Privacy Policy</a>.
        </p>
      </form>
    </>
  );
}
