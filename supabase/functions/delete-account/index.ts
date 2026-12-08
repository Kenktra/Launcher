import { ApiError } from "../_shared/errors.ts";
import {
  errorResponse,
  handleOptions,
  ok,
  readJson,
  requireMethod,
} from "../_shared/http.ts";
import { requireUser } from "../_shared/supabase.ts";
import { deleteAccount, verifyPseudoPassword } from "../_shared/account.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const { user, admin } = await requireUser(req);
    const body = await readJson(req);
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) {
      throw new ApiError(
        400,
        "password_required",
        "Le mot de passe est requis.",
      );
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("pseudo")
      .eq("id", user.id)
      .maybeSingle();
    if (!profile) {
      throw new ApiError(404, "profile_not_found", "Profil introuvable.");
    }

    const valid = await verifyPseudoPassword(profile.pseudo, password);
    if (!valid) {
      throw new ApiError(401, "invalid_credentials", "Mot de passe incorrect.");
    }

    await deleteAccount(admin, user.id);
    return ok({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
});
