import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ApiError } from "./errors.ts";
import { anonClient } from "./supabase.ts";
import { INTERNAL_EMAIL_DOMAIN } from "./constants.ts";

export async function verifyPseudoPassword(
  pseudo: string,
  password: string,
): Promise<boolean> {
  const { data, error } = await anonClient().auth.signInWithPassword({
    email: `${pseudo}@${INTERNAL_EMAIL_DOMAIN}`,
    password,
  });
  return !error && Boolean(data.session);
}

export async function deleteAccount(
  admin: SupabaseClient,
  userId: string,
): Promise<void> {
  const { data: objects, error: listError } = await admin.storage
    .from("covers")
    .list(userId, { limit: 1000 });

  if (listError) {
    throw new ApiError(
      500,
      "storage_cleanup_failed",
      "Impossible de nettoyer les jaquettes.",
    );
  }

  if (objects && objects.length > 0) {
    const paths = objects.map((object) => `${userId}/${object.name}`);
    const { error: removeError } = await admin.storage.from("covers").remove(
      paths,
    );
    if (removeError) {
      throw new ApiError(
        500,
        "storage_cleanup_failed",
        "Impossible de nettoyer les jaquettes.",
      );
    }
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    throw new ApiError(
      500,
      "delete_account_failed",
      "Suppression du compte impossible.",
    );
  }
}
