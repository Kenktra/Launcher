import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
import { asUuid } from "../_shared/validation.ts";
import { COVER_MIME_TYPES, MAX_COVER_BYTES } from "../_shared/constants.ts";

const EXTENSIONS: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const { user, admin } = await requireUser(req);
    await enforceRateLimit(admin, `cover_upload:${user.id}`, 60, 3600);

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new ApiError(400, "invalid_form", "Formulaire multipart invalide.");
    }

    const gameValue = form.get("gameId");
    const fileValue = form.get("file");
    if (typeof gameValue !== "string" || !(fileValue instanceof File)) {
      throw new ApiError(
        400,
        "invalid_form",
        "Les champs gameId et file sont requis.",
      );
    }

    const gameId = asUuid(gameValue, "gameId");
    const file = fileValue;
    const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;

    if (!(COVER_MIME_TYPES as readonly string[]).includes(mime)) {
      throw new ApiError(
        400,
        "invalid_cover_type",
        "La jaquette doit être WebP, JPEG ou PNG.",
      );
    }
    if (file.size < 1 || file.size > MAX_COVER_BYTES) {
      throw new ApiError(
        400,
        "invalid_cover_size",
        "La jaquette doit faire moins de 512 Ko.",
      );
    }

    const { data: game } = await admin
      .from("games")
      .select("id, user_id")
      .eq("id", gameId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!game) throw new ApiError(404, "game_not_found", "Jeu introuvable.");

    const extension = EXTENSIONS[mime];
    const path = `${user.id}/${gameId}.${extension}`;

    // Remove previous variants of this game's cover (e.g. .webp -> .png).
    const { data: existingObjects } = await admin.storage
      .from("covers")
      .list(user.id, { search: gameId, limit: 100 });
    const previousPaths = (existingObjects ?? [])
      .filter((object) => object.name.startsWith(`${gameId}.`))
      .map((object) => `${user.id}/${object.name}`);
    if (previousPaths.length > 0) {
      await admin.storage.from("covers").remove(previousPaths);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const { error: uploadError } = await admin.storage.from("covers").upload(
      path,
      bytes,
      {
        contentType: mime,
        upsert: true,
      },
    );
    if (uploadError) {
      throw new ApiError(
        500,
        "cover_upload_failed",
        "Envoi de la jaquette impossible.",
      );
    }

    const { error: updateError } = await admin
      .from("games")
      .update({ cover_path: path, updated_at: new Date().toISOString() })
      .eq("id", gameId)
      .eq("user_id", user.id);

    if (updateError) {
      throw new ApiError(
        500,
        "cover_link_failed",
        "Liaison de la jaquette impossible.",
      );
    }

    const { data: signed, error: signError } = await admin.storage
      .from("covers")
      .createSignedUrl(path, 3600);
    if (signError || !signed?.signedUrl) {
      throw new ApiError(
        500,
        "cover_sign_failed",
        "Génération de l’URL signée impossible.",
      );
    }

    return ok({ path, signedUrl: signed.signedUrl, expiresIn: 3600 });
  } catch (error) {
    return errorResponse(error);
  }
});
