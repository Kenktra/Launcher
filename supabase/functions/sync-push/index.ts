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
import {
  asUuid,
  isRecord,
  sanitizeCuration,
  sanitizeGames,
  sanitizeSettings,
} from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const { user, admin } = await requireUser(req);
    await enforceRateLimit(admin, `sync_push:${user.id}`, 120, 60);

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
        "Cet appareil est révoqué : synchronisation refusée.",
      );
    }

    const games = sanitizeGames(body.games);
    const ids = new Set<string>();
    for (const game of games) {
      if (game.deviceId !== deviceId) {
        throw new ApiError(
          400,
          "device_mismatch",
          "Chaque jeu doit appartenir à l’appareil qui effectue la synchronisation.",
        );
      }
      if (ids.has(game.id)) {
        throw new ApiError(
          400,
          "duplicate_game",
          "Un jeu est présent deux fois dans le lot.",
        );
      }
      ids.add(game.id);
    }

    const { data: existingRows, error: existingError } = games.length
      ? await admin.from("games").select("id, user_id, revision, added_at").in(
        "id",
        Array.from(ids),
      )
      : { data: [], error: null };

    if (existingError) {
      throw new ApiError(
        500,
        "sync_query_failed",
        "Lecture des jeux existants impossible.",
      );
    }

    const existingById = new Map<string, Record<string, unknown>>();
    for (const row of existingRows ?? []) {
      if (row.user_id !== user.id) {
        throw new ApiError(
          403,
          "game_ownership",
          "Un jeu appartient à un autre compte.",
        );
      }
      existingById.set(String(row.id), row);
    }

    const now = new Date().toISOString();
    const rows = games
      .filter((game) => {
        const existing = existingById.get(game.id);
        return !existing || game.revision >= Number(existing.revision ?? 0);
      })
      .map((game) => {
        const existing = existingById.get(game.id);
        return {
          id: game.id,
          user_id: user.id,
          device_id: deviceId,
          title: game.title,
          platform: game.platform,
          favorite: game.favorite,
          playtime_seconds: game.playtimeSeconds,
          external_id: game.externalId,
          metadata: game.metadata,
          added_at: existing?.added_at ?? game.addedAt ?? now,
          updated_at: now,
          deleted_at: game.deletedAt,
          revision: game.revision,
        };
      });

    if (rows.length > 0) {
      const { error } = await admin.from("games").upsert(rows, {
        onConflict: "id",
      });
      if (error) {
        throw new ApiError(
          500,
          "sync_push_failed",
          "Synchronisation des jeux impossible.",
        );
      }
    }

    let settingsApplied = false;
    if (body.settings !== undefined) {
      const settings = sanitizeSettings(body.settings);
      const update: Record<string, unknown> = {};
      if (settings.themeId !== undefined) update.theme_id = settings.themeId;
      if (settings.reducedMotion !== undefined) {
        update.reduced_motion = settings.reducedMotion;
      }
      if (settings.performanceMode !== undefined) {
        update.performance_mode = settings.performanceMode;
      }
      if (settings.syncEnabled !== undefined) {
        update.sync_enabled = settings.syncEnabled;
      }

      if (Object.keys(update).length > 0) {
        const { error } = await admin
          .from("user_settings")
          .upsert({ user_id: user.id, ...update }, { onConflict: "user_id" });
        if (error) {
          throw new ApiError(
            500,
            "settings_push_failed",
            "Synchronisation des réglages impossible.",
          );
        }
        settingsApplied = true;
      }
    }

    let curationApplied = false;
    if (body.curation !== undefined && body.curation !== null) {
      if (!isRecord(body.curation)) {
        throw new ApiError(
          400,
          "invalid_curation",
          "Le champ curation doit être un objet.",
        );
      }
      const bans = sanitizeCuration(body.curation.bans, "bans");
      const ignored = sanitizeCuration(body.curation.ignored, "ignored");
      const { error } = await admin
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
        );
      if (error) {
        throw new ApiError(
          500,
          "curation_push_failed",
          "Synchronisation de la curation impossible.",
        );
      }
      curationApplied = true;
    }

    await admin
      .from("devices")
      .update({ last_seen_at: now })
      .eq("id", deviceId);

    return ok({
      serverTime: now,
      applied: {
        games: rows.length,
        settings: settingsApplied,
        curation: curationApplied,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
});
