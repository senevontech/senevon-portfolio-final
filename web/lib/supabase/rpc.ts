import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from "./config";

/**
 * Tiny client for calling public Postgres functions through the Supabase REST API.
 * Used on the public pages so they don't need to load supabase-js.
 */
export class RpcError extends Error {
  constructor(
    public code: string,
    public status: number
  ) {
    super(code);
    this.name = "RpcError";
  }
}

export async function rpc(fn: string, args: Record<string, unknown>, init: { keepalive?: boolean } = {}) {
  if (!supabaseConfigured) throw new RpcError("not_configured", 0);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: SUPABASE_ANON_KEY
  };
  // Legacy anon keys are JWTs and also go in Authorization. New publishable keys
  // (sb_publishable_...) must only be sent as `apikey`.
  if (SUPABASE_ANON_KEY.startsWith("eyJ")) headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;

  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers,
      body: JSON.stringify(args),
      keepalive: init.keepalive
    });
  } catch {
    throw new RpcError("network_error", 0);
  }

  if (!response.ok) {
    let code = "request_failed";
    try {
      const body = (await response.json()) as { message?: string };
      if (body.message) code = body.message;
    } catch {
      // Non-JSON error body: keep the generic code.
    }
    throw new RpcError(code, response.status);
  }
}
