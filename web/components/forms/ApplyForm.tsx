"use client";

import { useState } from "react";
import { checkResume, RESUME_ACCEPT, uploadResume } from "@/lib/cloudinary";
import { careers } from "@/lib/content";
import { formErrorMessage } from "@/lib/formErrors";
import { rpc } from "@/lib/supabase/rpc";

type Status = "idle" | "uploading" | "sending" | "sent";

export function ApplyForm({ initialRoleId = "" }: { initialRoleId?: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const busy = status === "uploading" || status === "sending";

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();

    if (value("website")) {
      setStatus("sent");
      return;
    }

    const resume = data.get("resume");
    if (!(resume instanceof File) || resume.size === 0) {
      setError(formErrorMessage(new Error("invalid_resume"), "apply"));
      return;
    }
    const fileProblem = checkResume(resume);
    if (fileProblem) {
      setError(formErrorMessage(new Error(fileProblem), "apply"));
      return;
    }

    const role = careers.find((r) => r.id === value("role"));
    setError(null);

    try {
      setStatus("uploading");
      const resumeUrl = await uploadResume(resume);

      setStatus("sending");
      await rpc("submit_application", {
        p_name: value("name"),
        p_email: value("email"),
        p_phone: value("phone") || null,
        p_location: value("location") || null,
        p_portfolio: value("portfolio") || null,
        p_message: value("message") || null,
        p_role_id: role?.id ?? null,
        p_role_title: role?.title ?? "General application",
        p_team: role?.team ?? null,
        p_resume_url: resumeUrl,
        p_source: window.location.pathname
      });
      setStatus("sent");
    } catch (err) {
      setError(formErrorMessage(err, "apply"));
      setStatus("idle");
    }
  }

  if (status === "sent") {
    return (
      <div role="status">
        <p className="eyebrow">Application sent</p>
        <h2 id="dialog-title" className="h3">
          Thank you for applying. We read every application and will reply by email.
        </h2>
      </div>
    );
  }

  return (
    <>
      <p className="eyebrow">Careers</p>
      <h2 id="dialog-title" className="h3">
        Apply to Senevon
      </h2>

      <form className="form" onSubmit={onSubmit}>
        <label className="field">
          <span>Role</span>
          <select name="role" defaultValue={initialRoleId}>
            {careers.map((role) => (
              <option key={role.id} value={role.id}>
                {role.title} · {role.team}
              </option>
            ))}
            <option value="">General application</option>
          </select>
        </label>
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
          <span>
            Location <span className="muted">(optional)</span>
          </span>
          <input name="location" autoComplete="address-level2" maxLength={120} placeholder="City, country" />
        </label>
        <label className="field">
          <span>
            Portfolio, GitHub or LinkedIn <span className="muted">(optional)</span>
          </span>
          <input name="portfolio" type="url" maxLength={500} placeholder="https://" />
        </label>
        <label className="field">
          <span>
            Resume <span className="muted">(PDF, DOC or DOCX, up to 5 MB)</span>
          </span>
          <input name="resume" type="file" accept={RESUME_ACCEPT} required />
        </label>
        <label className="field">
          <span>
            Anything else? <span className="muted">(optional)</span>
          </span>
          <textarea name="message" rows={4} maxLength={5000} />
        </label>
        <label className="honeypot" aria-hidden="true">
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
        <label className="check">
          <input type="checkbox" name="consent" required />
          <span className="small">
            I agree that Senevon may store my application to assess it, as described in the{" "}
            <a href="/privacy-policy/">Privacy Policy</a>.
          </span>
        </label>

        {error && (
          <p role="alert" className="form__error">
            {error}
          </p>
        )}

        <button type="submit" className="button" disabled={busy}>
          {status === "uploading" ? "Uploading resume…" : status === "sending" ? "Sending…" : "Send application"}
        </button>
      </form>
    </>
  );
}
