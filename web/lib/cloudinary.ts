const CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? "";
const UPLOAD_PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET ?? "";

export const cloudinaryConfigured = Boolean(CLOUD_NAME && UPLOAD_PRESET);

export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
export const RESUME_ACCEPT = ".pdf,.doc,.docx";
const RESUME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];

/** Returns an error code, or null when the file is acceptable. */
export function checkResume(file: File): string | null {
  const extOk = /\.(pdf|docx?)$/i.test(file.name);
  if (!extOk && !RESUME_TYPES.includes(file.type)) return "resume_type";
  if (file.size > RESUME_MAX_BYTES) return "resume_size";
  if (file.size === 0) return "resume_empty";
  return null;
}

/**
 * Unsigned upload of a resume to Cloudinary. Documents go up as "raw" files:
 * Cloudinary blocks delivery of PDFs uploaded as images on most accounts.
 */
export async function uploadResume(file: File): Promise<string> {
  if (!cloudinaryConfigured) throw new Error("cloudinary_not_configured");

  const body = new FormData();
  body.append("file", file);
  body.append("upload_preset", UPLOAD_PRESET);
  body.append("folder", "senevon/resumes");

  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/raw/upload`, {
    method: "POST",
    body
  });
  if (!response.ok) throw new Error("upload_failed");

  const result = (await response.json()) as { secure_url?: string };
  if (!result.secure_url) throw new Error("upload_failed");
  return result.secure_url;
}
