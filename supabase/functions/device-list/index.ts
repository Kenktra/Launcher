import {
  errorResponse,
  handleOptions,
  ok,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { publicDevice } from "../_shared/serializers.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "GET");
    const { user, admin } = await requireUser(req);

    const { data: devices, error } = await admin
      .from("devices")
      .select("*")
      .eq("user_id", user.id)
      .order("last_seen_at", { ascending: false });

    if (error) {
      return ok({ devices: [] });
    }

    return ok({ devices: (devices ?? []).map(publicDevice) });
  } catch (error) {
    return errorResponse(error);
  }
});
