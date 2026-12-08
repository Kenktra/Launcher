import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  readJson,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
import { sanitizeDevice } from "../_shared/validation.ts";
import { publicDevice } from "../_shared/serializers.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const { user, admin } = await requireUser(req);
    await enforceRateLimit(admin, `device_register:${user.id}`, 30, 3600);

    const body = await readJson(req);
    const device = sanitizeDevice(body);

    const { data: existing } = await admin
      .from("devices")
      .select("*")
      .eq("user_id", user.id)
      .eq("device_key", device.deviceKey)
      .maybeSingle();

    if (existing?.revoked_at) {
      throw new ApiError(
        403,
        "device_revoked",
        "Cet appareil a été révoqué. Génère une nouvelle identité d’appareil pour le réenregistrer.",
      );
    }

    if (existing) {
      const { data: updated, error } = await admin
        .from("devices")
        .update({
          name: device.name,
          platform: device.platform,
          app_version: device.appVersion,
          last_seen_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error) {
        throw new ApiError(
          500,
          "device_update_failed",
          "Mise à jour de l’appareil impossible.",
        );
      }
      return ok({ device: publicDevice(updated) });
    }

    const { data: created, error } = await admin
      .from("devices")
      .insert({
        user_id: user.id,
        device_key: device.deviceKey,
        name: device.name,
        platform: device.platform,
        app_version: device.appVersion,
      })
      .select("*")
      .single();

    if (error) {
      throw new ApiError(
        500,
        "device_register_failed",
        "Enregistrement de l’appareil impossible.",
      );
    }
    return ok({ device: publicDevice(created) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
});
