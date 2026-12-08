import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ApiError } from "./errors.ts";

export async function enforceRateLimit(
  admin: SupabaseClient,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const { data, error } = await admin.rpc("consume_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    throw new ApiError(
      500,
      "rate_limit_unavailable",
      "Impossible de vérifier la limite.",
    );
  }
  if (data !== true) {
    throw new ApiError(
      429,
      "rate_limited",
      "Trop de requêtes. Réessaie plus tard.",
    );
  }
}
