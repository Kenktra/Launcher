import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  readJson,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { blockedBetween } from "../_shared/friends.ts";
import { asEnum, asUuid } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const { user, admin } = await requireUser(req);
    const body = await readJson(req);
    const friendshipId = asUuid(body.friendshipId, "friendshipId");
    const action = asEnum(
      body.action,
      ["accept", "decline"] as const,
      "action",
    );

    const { data: friendship, error } = await admin
      .from("friendships")
      .select("*")
      .eq("id", friendshipId)
      .maybeSingle();

    if (error) {
      throw new ApiError(500, "friend_query_failed", "Demande introuvable.");
    }
    if (!friendship) {
      throw new ApiError(
        404,
        "friend_request_not_found",
        "Demande introuvable.",
      );
    }
    if (friendship.addressee_id !== user.id) {
      throw new ApiError(
        403,
        "not_addressee",
        "Cette demande ne t’est pas destinée.",
      );
    }
    if (friendship.status !== "pending") {
      throw new ApiError(
        409,
        "not_pending",
        "Cette demande n’est plus en attente.",
      );
    }

    if (
      action === "accept" &&
      (await blockedBetween(admin, user.id, friendship.requester_id))
    ) {
      throw new ApiError(403, "blocked", "Acceptation impossible.");
    }

    const { data: updated, error: updateError } = await admin
      .from("friendships")
      .update({ status: action === "accept" ? "accepted" : "declined" })
      .eq("id", friendshipId)
      .select("*")
      .single();

    if (updateError) {
      throw new ApiError(500, "friend_update_failed", "Réponse impossible.");
    }
    return ok({ friendship: updated });
  } catch (error) {
    return errorResponse(error);
  }
});
