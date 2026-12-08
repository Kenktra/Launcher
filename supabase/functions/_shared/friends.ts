import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type FriendshipView =
  | "none"
  | "pending_out"
  | "pending_in"
  | "accepted"
  | "declined"
  | "blocked";

export async function blockedBetween(
  admin: SupabaseClient,
  first: string,
  second: string,
): Promise<boolean> {
  const { data, error } = await admin
    .from("blocks")
    .select("blocker_id")
    .or(
      `and(blocker_id.eq.${first},blocked_id.eq.${second}),and(blocker_id.eq.${second},blocked_id.eq.${first})`,
    )
    .limit(1);

  if (error) throw error;
  return Boolean(data && data.length > 0);
}

export async function friendshipFor(
  admin: SupabaseClient,
  userId: string,
  otherId: string,
): Promise<
  | { id: string; status: string; requesterId: string; addresseeId: string }
  | null
> {
  const { data, error } = await admin
    .from("friendships")
    .select("id, status, requester_id, addressee_id")
    .or(
      `and(requester_id.eq.${userId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${userId})`,
    )
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    status: data.status,
    requesterId: data.requester_id,
    addresseeId: data.addressee_id,
  };
}

export async function friendshipView(
  admin: SupabaseClient,
  userId: string,
  otherId: string,
): Promise<FriendshipView> {
  if (await blockedBetween(admin, userId, otherId)) return "blocked";

  const friendship = await friendshipFor(admin, userId, otherId);
  if (!friendship) return "none";
  if (friendship.status === "accepted") return "accepted";
  if (friendship.status === "declined") return "declined";
  if (friendship.status === "blocked") return "blocked";
  return friendship.requesterId === userId ? "pending_out" : "pending_in";
}
