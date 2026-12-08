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
import { blockedBetween, friendshipFor } from "../_shared/friends.ts";
import { normalizePseudo } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const { user, admin } = await requireUser(req);
    await enforceRateLimit(admin, `friend_request:${user.id}`, 30, 3600);

    const body = await readJson(req);
    const pseudo = normalizePseudo(body.pseudo);

    const { data: target } = await admin
      .from("profiles")
      .select("id, pseudo")
      .eq("pseudo", pseudo)
      .maybeSingle();
    if (!target) {
      throw new ApiError(404, "profile_not_found", "Profil introuvable.");
    }
    if (target.id === user.id) {
      throw new ApiError(
        400,
        "self_request",
        "Impossible de s’ajouter soi-même.",
      );
    }

    if (await blockedBetween(admin, user.id, target.id)) {
      throw new ApiError(403, "blocked", "Cette demande est impossible.");
    }

    const existing = await friendshipFor(admin, user.id, target.id);
    if (existing) {
      if (existing.status === "accepted") {
        throw new ApiError(409, "already_friends", "Vous êtes déjà amis.");
      }
      if (existing.status === "pending") {
        throw new ApiError(
          409,
          "request_pending",
          "Une demande est déjà en attente.",
        );
      }
      if (existing.status === "blocked") {
        throw new ApiError(403, "blocked", "Cette demande est impossible.");
      }

      const { data: updated, error } = await admin
        .from("friendships")
        .update({
          requester_id: user.id,
          addressee_id: target.id,
          status: "pending",
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error) {
        throw new ApiError(500, "friend_request_failed", "Demande impossible.");
      }
      return ok({ friendship: updated }, 201);
    }

    const { data: created, error } = await admin
      .from("friendships")
      .insert({
        requester_id: user.id,
        addressee_id: target.id,
        status: "pending",
      })
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        throw new ApiError(
          409,
          "request_pending",
          "Une demande est déjà en attente.",
        );
      }
      throw new ApiError(500, "friend_request_failed", "Demande impossible.");
    }

    return ok({ friendship: created }, 201);
  } catch (error) {
    return errorResponse(error);
  }
});
