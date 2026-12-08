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
import {
  generateRecoveryCode,
  hashRecoveryCode,
  randomSalt,
} from "../_shared/recovery.ts";
import { INTERNAL_EMAIL_DOMAIN } from "../_shared/constants.ts";
import {
  normalizePseudo,
  optionalText,
  validatePassword,
} from "../_shared/validation.ts";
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
    await enforceRateLimit(admin, `register:${ip}`, 5, 3600);

    const body = await readJson(req);
    const pseudo = normalizePseudo(body.pseudo);
    const password = validatePassword(body.password);
    const displayName = optionalText(body.displayName, 60, "displayName") ??
      pseudo;

    const { data: existing } = await admin
      .from("profiles")
      .select("id")
      .eq("pseudo", pseudo)
      .maybeSingle();

    if (existing) {
      throw new ApiError(409, "pseudo_taken", "Ce pseudo est déjà utilisé.");
    }

    const recoveryCode = generateRecoveryCode();
    const salt = randomSalt();
    const recoveryHash = await hashRecoveryCode(recoveryCode, salt);
    const email = `${pseudo}@${INTERNAL_EMAIL_DOMAIN}`;

    const { data: created, error: createError } = await admin.auth.admin
      .createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          pseudo,
          display_name: displayName,
        },
      });

    if (createError || !created.user) {
      const message = createError?.message?.toLowerCase() ?? "";
      if (message.includes("already") || message.includes("duplicate")) {
        throw new ApiError(409, "pseudo_taken", "Ce pseudo est déjà utilisé.");
      }
      throw new ApiError(
        500,
        "register_failed",
        "Création du compte impossible.",
      );
    }

    const userId = created.user.id;
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (profileError || !profile) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
      throw new ApiError(
        500,
        "profile_creation_failed",
        "Profil utilisateur introuvable.",
      );
    }

    // The recovery hash is stored only in the RLS-protected recovery_codes
    // table, never in auth user_metadata (which the client can read).
    const { error: recoveryError } = await admin.from("recovery_codes").insert({
      user_id: userId,
      code_hash: recoveryHash,
      salt,
    });
    if (recoveryError) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
      throw new ApiError(
        500,
        "recovery_creation_failed",
        "Code de récupération non enregistré.",
      );
    }

    const { data: settings } = await admin
      .from("user_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    let session: ReturnType<typeof sessionPayload> = null;
    try {
      const { data: signIn, error: signInError } = await anonClient().auth
        .signInWithPassword({
          email,
          password,
        });
      if (!signInError && signIn.session) {
        session = sessionPayload(signIn.session);
      }
    } catch {
      // The account exists; the client can sign in explicitly if this failed.
    }

    return ok(
      {
        profile: publicProfile(profile),
        settings: publicSettings(settings),
        session,
        recoveryCode,
      },
      201,
    );
  } catch (error) {
    return errorResponse(error);
  }
});
