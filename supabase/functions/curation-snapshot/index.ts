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
import { asUuid, sanitizeCuration } from "../_shared/validation.ts";
import { publicCuration } from "../_shared/serializers.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user, admin } = await requireUser(req);

    if (req.method === "GET") {
      const url = new URL(req.url);
      const deviceParam = url.searchParams.get("deviceId");
      let query = admin.from("curation_snapshots").select("*").eq(
        "user_id",
        user.id,
      );
      if (deviceParam) {
        query = query.eq("device_id", asUuid(deviceParam, "deviceId"));
      }

      const { data, error } = await query;
      if (error) {
        throw new ApiError(
          500,
          "curation_read_failed",
          "Lecture de la curation impossible.",
        );
      }
      return ok({ snapshots: (data ?? []).map(publicCuration) });
    }

    requireMethod(req, "PUT");
    await enforceRateLimit(admin, `curation:${user.id}`, 60, 60);

    const body = await readJson(req);
    const deviceId = asUuid(body.deviceId, "deviceId");
    const { data: device } = await admin
      .from("devices")
      .select("id, revoked_at")
      .eq("id", deviceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!device) {
      throw new ApiError(404, "device_not_found", "Appareil introuvable.");
    }
    if (device.revoked_at) {
      throw new ApiError(
        403,
        "device_revoked",
        "Appareil révoqué : curation en lecture seule.",
      );
    }

    const bans = sanitizeCuration(body.bans, "bans");
    const ignored = sanitizeCuration(body.ignored, "ignored");
    const now = new Date().toISOString();

    const { data, error } = await admin
      .from("curation_snapshots")
      .upsert(
        {
          device_id: deviceId,
          user_id: user.id,
          bans,
          ignored,
          updated_at: now,
        },
        { onConflict: "device_id" },
      )
      .select("*")
      .single();

    if (error) {
      throw new ApiError(
        500,
        "curation_write_failed",
        "Enregistrement de la curation impossible.",
      );
    }

    await admin.from("devices").update({ last_seen_at: now }).eq(
      "id",
      deviceId,
    );
    return ok({ snapshot: publicCuration(data) });
  } catch (error) {
    return errorResponse(error);
  }
});
