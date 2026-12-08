import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
import { asUuid, isValidCoverPath } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "GET");
    const { user, client, admin } = await requireUser(req);
    await enforceRateLimit(admin, `cover_url:${user.id}`, 300, 3600);

    const url = new URL(req.url);
    const path = (url.searchParams.get("path") ?? "").trim();
    if (!isValidCoverPath(path)) {
      throw new ApiError(
        400,
        "invalid_cover_path",
        "Chemin de jaquette invalide.",
      );
    }

    const ownerId = asUuid(path.split("/")[0], "ownerId");
    const { data: allowed, error: accessError } = await client.rpc(
      "can_view_library",
      {
        p_owner: ownerId,
      },
    );
    if (accessError) {
      throw new ApiError(
        500,
        "cover_access_failed",
        "Vérification d’accès impossible.",
      );
    }
    if (allowed !== true) {
      throw new ApiError(
        403,
        "library_forbidden",
        "Cette bibliothèque n’est pas accessible.",
      );
    }

    const { data: game } = await admin
      .from("games")
      .select("id")
      .eq("user_id", ownerId)
      .eq("cover_path", path)
      .maybeSingle();
    if (!game) {
      throw new ApiError(404, "cover_not_found", "Jaquette introuvable.");
    }

    const { data: signed, error } = await admin.storage
      .from("covers")
      .createSignedUrl(path, 3600);
    if (error || !signed?.signedUrl) {
      throw new ApiError(
        500,
        "cover_sign_failed",
        "Génération de l’URL signée impossible.",
      );
    }

    return ok({
      signedUrl: signed.signedUrl,
      expiresIn: 3600,
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    });
  } catch (error) {
    return errorResponse(error);
  }
});
