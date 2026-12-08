import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  parseSince,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
import { asUuid } from "../_shared/validation.ts";
import {
  publicCuration,
  publicDevice,
  publicGame,
  publicSettings,
} from "../_shared/serializers.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "GET");
    const { user, admin } = await requireUser(req);
    await enforceRateLimit(admin, `sync_pull:${user.id}`, 120, 60);

    const url = new URL(req.url);
    const deviceId = asUuid(url.searchParams.get("deviceId"), "deviceId");
    const since = parseSince(url.searchParams.get("since"));

    const { data: device } = await admin
      .from("devices")
      .select("id")
      .eq("id", deviceId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!device) {
      throw new ApiError(404, "device_not_found", "Appareil introuvable.");
    }

    let gamesQuery = admin
      .from("games")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: true })
      .limit(5000);
    if (since) gamesQuery = gamesQuery.gt("updated_at", since);

    const { data: games, error: gamesError } = await gamesQuery;
    if (gamesError) {
      throw new ApiError(
        500,
        "sync_pull_failed",
        "Lecture des jeux impossible.",
      );
    }

    const { data: settings } = await admin
      .from("user_settings")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: devices } = await admin
      .from("devices")
      .select("*")
      .eq("user_id", user.id)
      .order("last_seen_at", { ascending: false });

    const { data: curation } = await admin
      .from("curation_snapshots")
      .select("*")
      .eq("user_id", user.id);

    const serverTime = new Date().toISOString();

    return ok({
      serverTime,
      hasMore: (games ?? []).length >= 5000,
      games: (games ?? []).map(publicGame),
      settings: publicSettings(settings),
      devices: (devices ?? []).map(publicDevice),
      curation: (curation ?? []).map(publicCuration),
    });
  } catch (error) {
    return errorResponse(error);
  }
});
