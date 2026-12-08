import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { publicProfile } from "../_shared/serializers.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "GET");
    const { user, client, admin } = await requireUser(req);
    const url = new URL(req.url);
    const query = (url.searchParams.get("q") ?? "").trim();

    if (query.length < 2 || query.length > 50) {
      throw new ApiError(
        400,
        "invalid_query",
        "La recherche doit contenir entre 2 et 50 caractères.",
      );
    }

    const { data: rows, error } = await client.rpc("search_profiles", {
      p_query: query,
      p_limit: 20,
    });
    if (error) {
      throw new ApiError(500, "search_failed", "Recherche impossible.");
    }

    const { data: friendships } = await admin
      .from("friendships")
      .select("requester_id, addressee_id, status")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    const statusByUser = new Map<string, string>();
    for (const friendship of friendships ?? []) {
      const otherId = friendship.requester_id === user.id
        ? friendship.addressee_id
        : friendship.requester_id;
      statusByUser.set(otherId, friendship.status);
    }

    const results = (rows ?? []).map((row: Record<string, unknown>) => {
      const id = String(row.id);
      const rawStatus = statusByUser.get(id);
      let friendshipStatus: string = "none";
      if (rawStatus === "accepted") friendshipStatus = "accepted";
      else if (rawStatus === "pending") {
        friendshipStatus = "pending";
      } else if (rawStatus === "blocked") friendshipStatus = "blocked";
      else if (rawStatus === "declined") friendshipStatus = "declined";

      return {
        ...publicProfile(row),
        friendshipStatus,
      };
    });

    return ok({ results });
  } catch (error) {
    return errorResponse(error);
  }
});
