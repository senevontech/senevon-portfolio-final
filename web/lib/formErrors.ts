import { site } from "./content";
import { RpcError } from "./supabase/rpc";

const messages: Record<string, string> = {
  invalid_name: "Please enter your name.",
  invalid_email: "Please enter a valid email address.",
  invalid_phone: "Please enter a valid phone number, or leave it empty.",
  invalid_message: "Please write a message (up to 5,000 characters).",
  invalid_portfolio: "Portfolio links must start with http:// or https://.",
  invalid_resume: "Please attach your resume.",
  resume_type: "Resumes must be a PDF, DOC or DOCX file.",
  resume_size: "Resumes must be 5 MB or smaller.",
  resume_empty: "That file looks empty. Please choose another.",
  upload_failed: "We couldn’t upload your resume. Please try again.",
  rate_limited: "You’ve sent several submissions already. Please try again in an hour.",
  network_error: "We couldn’t reach the server. Check your connection and try again."
};

export function formErrorMessage(error: unknown, kind: "contact" | "apply"): string {
  const code = error instanceof RpcError || error instanceof Error ? error.message : "";

  if (code === "not_configured" || code === "cloudinary_not_configured") {
    return kind === "apply"
      ? `Online applications aren’t available right now. Please email ${site.careersEmail}.`
      : "The contact form isn’t available right now. Please try again later.";
  }
  return messages[code] ?? "Something went wrong. Please try again.";
}
