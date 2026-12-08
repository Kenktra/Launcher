import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  readJson,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { deleteAccount, verifyPseudoPassword } from "../_shared/account.ts";
import {
  asLibraryVisibility,
  isRecord,
  optionalText,
  sanitizeSettings,
} from "../_shared/validation.ts";
import { publicProfile, publicSettings } from "../_shared/serializers.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user, admin } = await requireUser(req);

    if (req.method === "GET") {
      const { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      if (profileError || !profile) {
        throw new ApiError(404, "profile_not_found", "Profil introuvable.");
      }
      const { data: settings } = await admin
        .from("user_settings")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      return ok({
        profile: publicProfile(profile),
        settings: publicSettings(settings),
      });
    }

    if (req.method === "PATCH") {
      const body = await readJson(req);
      const profileUpdate: Record<string, unknown> = {};

      if (body.displayName !== undefined) {
        profileUpdate.display_name =
          optionalText(body.displayName, 60, "displayName") ?? "";
        if (!profileUpdate.display_name) {
          throw new ApiError(
            400,
            "invalid_display_name",
            "Le nom affiché est requis.",
          );
        }
      }
      if (body.bio !== undefined) {
        profileUpdate.bio = optionalText(body.bio, 500, "bio") ?? "";
      }
      if (body.avatarUrl !== undefined) {
        const avatar = optionalText(body.avatarUrl, 500, "avatarUrl");
        if (avatar && !/^https:\/\//i.test(avatar)) {
          throw new ApiError(
            400,
            "invalid_avatar",
            "L’avatar doit être une URL HTTPS.",
          );
        }
        profileUpdate.avatar_url = avatar;
      }
      if (body.libraryVisibility !== undefined) {
        profileUpdate.library_visibility = asLibraryVisibility(
          body.libraryVisibility,
        );
      }

      if (Object.keys(profileUpdate).length > 0) {
        const { error } = await admin
          .from("profiles")
          .update(profileUpdate)
          .eq("id", user.id);
        if (error) {
          throw new ApiError(
            500,
            "profile_update_failed",
            "Mise à jour du profil impossible.",
          );
        }
      }

      if (body.settings !== undefined) {
        if (!isRecord(body.settings)) {
          throw new ApiError(
            400,
            "invalid_settings",
            "Les réglages doivent être un objet.",
          );
        }
        const settings = sanitizeSettings(body.settings);
        const settingsUpdate: Record<string, unknown> = {};
        if (settings.themeId !== undefined) {
          settingsUpdate.theme_id = settings.themeId;
        }
        if (settings.reducedMotion !== undefined) {
          settingsUpdate.reduced_motion = settings.reducedMotion;
        }
        if (settings.performanceMode !== undefined) {
          settingsUpdate.performance_mode = settings.performanceMode;
        }
        if (settings.syncEnabled !== undefined) {
          settingsUpdate.sync_enabled = settings.syncEnabled;
        }

        if (Object.keys(settingsUpdate).length > 0) {
          const { error } = await admin
            .from("user_settings")
            .upsert(
              { user_id: user.id, ...settingsUpdate },
              { onConflict: "user_id" },
            );
          if (error) {
            throw new ApiError(
              500,
              "settings_update_failed",
              "Mise à jour des réglages impossible.",
            );
          }
        }
      }

      const { data: profile } = await admin
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      const { data: settings } = await admin
        .from("user_settings")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      return ok({
        profile: profile ? publicProfile(profile) : null,
        settings: publicSettings(settings),
      });
    }

    if (req.method === "DELETE") {
      const body = await readJson(req);
      const password = typeof body.password === "string" ? body.password : "";
      if (!password) {
        throw new ApiError(
          400,
          "password_required",
          "Le mot de passe est requis.",
        );
      }

      const { data: profile } = await admin
        .from("profiles")
        .select("pseudo")
        .eq("id", user.id)
        .maybeSingle();
      if (!profile) {
        throw new ApiError(404, "profile_not_found", "Profil introuvable.");
      }

      const valid = await verifyPseudoPassword(profile.pseudo, password);
      if (!valid) {
        throw new ApiError(
          401,
          "invalid_credentials",
          "Mot de passe incorrect.",
        );
      }

      await deleteAccount(admin, user.id);
      return ok({ deleted: true });
    }

    requireMethod(req, "GET");
    return ok({});
  } catch (error) {
    return errorResponse(error);
  }
});
