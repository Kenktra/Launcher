import {
  errorResponse,
  handleOptions,
  ok,
  requireMethod,
} from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";
import { ApiError } from "../_shared/errors.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "GET");
    const admin = adminClient();
    const { error } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .limit(1);

    if (error) {
      throw new ApiError(
        503,
        "database_unavailable",
        "Base de données indisponible.",
      );
    }

    return ok({
      status: "ok",
      service: "gamelauncher-sync",
      time: new Date().toISOString(),
    });
  } catch (error) {
    return errorResponse(error);
  }
});
