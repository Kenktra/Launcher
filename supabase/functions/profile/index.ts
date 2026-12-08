import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { friendshipView } from "../_shared/friends.ts";
import { publicGame, publicProfile } from "../_shared/serializers.ts";
import { asUuid, normalizePseudo } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "GET");
    const { user, admin } = await requireUser(req);
    const url = new URL(req.url);
    const idParam = url.searchParams.get("id");
    const pseudoParam = url.searchParams.get("pseudo");

    if (!idParam && !pseudoParam) {
      throw new ApiError(400, "missing_profile", "Fournis id ou pseudo.");
    }

    let query = admin.from("profiles").select("*");
    query = idParam
      ? query.eq("id", asUuid(idParam, "id"))
      : query.eq("pseudo", normalizePseudo(pseudoParam));

    const { data: profile, error } = await query.maybeSingle();
    if (error) {
      throw new ApiError(
        500,
        "profile_query_failed",
        "Lecture du profil impossible.",
      );
    }
    if (!profile) {
      throw new ApiError(404, "profile_not_found", "Profil introuvable.");
    }

    const status = await friendshipView(admin, user.id, profile.id);
    const isOwner = profile.id === user.id;
    const canViewLibrary = isOwner ||
      (status !== "blocked" &&
        (profile.library_visibility === "public" ||
          (profile.library_visibility === "friends" && status === "accepted")));

    let library: ReturnType<typeof publicGame>[] = [];
    if (canViewLibrary) {
      const { data: games, error: gamesError } = await admin
        .from("games")
        .select("*")
        .eq("user_id", profile.id)
        .is("deleted_at", null)
        .order("title", { ascending: true })
        .limit(1000);

      if (gamesError) {
        throw new ApiError(
          500,
          "library_query_failed",
          "Lecture de la bibliothèque impossible.",
        );
      }
      library = (games ?? []).map(publicGame);
    }

    return ok({
      profile: publicProfile(profile),
      friendshipStatus: status,
      canViewLibrary,
      library,
    });
  } catch (error) {
    return errorResponse(error);
  }
});
