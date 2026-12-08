import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  readJson,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { asUuid } from "../_shared/validation.ts";
import { publicDevice } from "../_shared/serializers.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const { user, admin } = await requireUser(req);
    const body = await readJson(req);
    const deviceId = asUuid(body.deviceId, "deviceId");

    const { data: device } = await admin
      .from("devices")
      .select("*")
      .eq("id", deviceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!device) {
      throw new ApiError(404, "device_not_found", "Appareil introuvable.");
    }

    const { data: updated, error } = await admin
      .from("devices")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", deviceId)
      .select("*")
      .single();

    if (error) {
      throw new ApiError(500, "device_revoke_failed", "Révocation impossible.");
    }
    return ok({ device: publicDevice(updated) });
  } catch (error) {
    return errorResponse(error);
  }
});
