import { ApiError } from "../_shared/errors.ts";
import {
  clientIp,
  errorResponse,
  handleOptions,
  ok,
  readJson,
  requireMethod,
} from "../_shared/http.ts";
import { adminClient, anonClient } from "../_shared/supabase.ts";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
import { INTERNAL_EMAIL_DOMAIN } from "../_shared/constants.ts";
import { normalizePseudo, validatePassword } from "../_shared/validation.ts";
import {
  publicProfile,
  publicSettings,
  sessionPayload,
} from "../_shared/serializers.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const ip = clientIp(req);
    const admin = adminClient();
    await enforceRateLimit(admin, `login_ip:${ip}`, 40, 300);

    const body = await readJson(req);
    const pseudo = normalizePseudo(body.pseudo);
    const password = validatePassword(body.password);
    await enforceRateLimit(admin, `login:${ip}:${pseudo}`, 10, 300);

    const { data: profile } = await admin
      .from("profiles")
      .select("*")
      .eq("pseudo", pseudo)
      .maybeSingle();

    // Always attempt authentication, even for an unknown pseudo, so the
    // response does not disclose whether the account exists.
    const { data: signIn, error } = await anonClient().auth.signInWithPassword({
      email: `${pseudo}@${INTERNAL_EMAIL_DOMAIN}`,
      password,
    });

    if (error || !signIn.session || !profile) {
      throw new ApiError(
        401,
        "invalid_credentials",
        "Pseudo ou mot de passe incorrect.",
      );
    }

    const { data: settings } = await admin
      .from("user_settings")
      .select("*")
      .eq("user_id", profile.id)
      .maybeSingle();

    return ok({
      profile: publicProfile(profile),
      settings: publicSettings(settings),
      session: sessionPayload(signIn.session),
    });
  } catch (error) {
    return errorResponse(error);
  }
});
