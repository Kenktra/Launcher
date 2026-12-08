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
    const { user, admin } = await requireUser(req);

    const { data: friendships, error } = await admin
      .from("friendships")
      .select("*")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
      .order("updated_at", { ascending: false });

    if (error) {
      throw new ApiError(
        500,
        "friends_read_failed",
        "Lecture des amis impossible.",
      );
    }

    const otherIds = new Set<string>();
    for (const friendship of friendships ?? []) {
      otherIds.add(
        friendship.requester_id === user.id
          ? friendship.addressee_id
          : friendship.requester_id,
      );
    }

    const profileById = new Map<string, Record<string, unknown>>();
    if (otherIds.size > 0) {
      const { data: profiles, error: profilesError } = await admin
        .from("profiles")
        .select("*")
        .in("id", Array.from(otherIds));
      if (profilesError) {
        throw new ApiError(
          500,
          "friends_profiles_failed",
          "Lecture des profils impossible.",
        );
      }
      for (const profile of profiles ?? []) {
        profileById.set(profile.id, profile);
      }
    }

    const friends: unknown[] = [];
    const incoming: unknown[] = [];
    const outgoing: unknown[] = [];

    for (const friendship of friendships ?? []) {
      const isRequester = friendship.requester_id === user.id;
      const otherId = isRequester
        ? friendship.addressee_id
        : friendship.requester_id;
      const profile = profileById.get(otherId);
      if (!profile) continue;

      const item = {
        friendshipId: friendship.id,
        status: friendship.status,
        createdAt: friendship.created_at,
        updatedAt: friendship.updated_at,
        profile: publicProfile(profile),
      };

      if (friendship.status === "accepted") friends.push(item);
      else if (friendship.status === "pending" && isRequester) {
        outgoing.push(item);
      } else if (friendship.status === "pending" && !isRequester) {
        incoming.push(item);
      }
    }

    return ok({ friends, incoming, outgoing });
  } catch (error) {
    return errorResponse(error);
  }
});
