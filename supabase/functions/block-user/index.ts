import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  readJson,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { asBoolean, asUuid } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const { user, admin } = await requireUser(req);
    const body = await readJson(req);
    const targetId = asUuid(body.userId, "userId");
    const blocked = asBoolean(body.blocked, "blocked");

    if (targetId === user.id) {
      throw new ApiError(
        400,
        "self_block",
        "Impossible de se bloquer soi-même.",
      );
    }

    const { data: target } = await admin
      .from("profiles")
      .select("id")
      .eq("id", targetId)
      .maybeSingle();
    if (!target) {
      throw new ApiError(404, "profile_not_found", "Profil introuvable.");
    }

    if (blocked) {
      const { error } = await admin
        .from("blocks")
        .upsert(
          { blocker_id: user.id, blocked_id: targetId },
          { onConflict: "blocker_id,blocked_id" },
        );
      if (error) throw new ApiError(500, "block_failed", "Blocage impossible.");

      await admin
        .from("friendships")
        .update({ status: "blocked" })
        .or(
          `and(requester_id.eq.${user.id},addressee_id.eq.${targetId}),and(requester_id.eq.${targetId},addressee_id.eq.${user.id})`,
        );
    } else {
      const { error } = await admin
        .from("blocks")
        .delete()
        .eq("blocker_id", user.id)
        .eq("blocked_id", targetId);
      if (error) {
        throw new ApiError(500, "unblock_failed", "Déblocage impossible.");
      }

      await admin
        .from("friendships")
        .update({ status: "declined" })
        .or(
          `and(requester_id.eq.${user.id},addressee_id.eq.${targetId}),and(requester_id.eq.${targetId},addressee_id.eq.${user.id})`,
        )
        .eq("status", "blocked");
    }

    return ok({ blocked });
  } catch (error) {
    return errorResponse(error);
  }
});
