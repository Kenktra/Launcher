import { ApiError } from "../_shared/errors.ts";
import {
  clientIp,
  errorResponse,
  handleOptions,
  ok,
  readJson,
  requireMethod,
} from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
import {
  generateRecoveryCode,
  hashRecoveryCode,
  randomSalt,
  verifyRecoveryCode,
} from "../_shared/recovery.ts";
import {
  normalizePseudo,
  requiredText,
  validatePassword,
} from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    requireMethod(req, "POST");
    const ip = clientIp(req);
    const admin = adminClient();
    await enforceRateLimit(admin, `recover_ip:${ip}`, 20, 900);

    const body = await readJson(req);
    const pseudo = normalizePseudo(body.pseudo);
    const newPassword = validatePassword(body.newPassword);
    const recoveryCode = requiredText(body.recoveryCode, 64, "recoveryCode");
    await enforceRateLimit(admin, `recover:${ip}:${pseudo}`, 5, 900);

    const { data: profile } = await admin
      .from("profiles")
      .select("id, pseudo")
      .eq("pseudo", pseudo)
      .maybeSingle();

    if (!profile) {
      throw new ApiError(
        401,
        "invalid_recovery",
        "Pseudo ou code de récupération incorrect.",
      );
    }

    const { data: recovery, error: recoveryError } = await admin
      .from("recovery_codes")
      .select("*")
      .eq("user_id", profile.id)
      .maybeSingle();

    if (recoveryError || !recovery) {
      throw new ApiError(
        401,
        "invalid_recovery",
        "Pseudo ou code de récupération incorrect.",
      );
    }

    if (
      recovery.locked_until &&
      new Date(recovery.locked_until).getTime() > Date.now()
    ) {
      throw new ApiError(
        429,
        "recovery_locked",
        "Trop de tentatives. Réessaie dans quelques minutes.",
      );
    }

    const valid = await verifyRecoveryCode(
      recoveryCode,
      recovery.salt,
      recovery.code_hash,
    );

    if (!valid) {
      const attempts = Number(recovery.attempts ?? 0) + 1;
      const lockedUntil = attempts >= 5
        ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
        : null;

      await admin
        .from("recovery_codes")
        .update({
          attempts: lockedUntil ? 0 : attempts,
          locked_until: lockedUntil,
        })
        .eq("user_id", profile.id);

      throw new ApiError(
        401,
        "invalid_recovery",
        "Pseudo ou code de récupération incorrect.",
      );
    }

    const { error: passwordError } = await admin.auth.admin.updateUserById(
      profile.id,
      {
        password: newPassword,
      },
    );
    if (passwordError) {
      throw new ApiError(
        500,
        "password_update_failed",
        "Mise à jour du mot de passe impossible.",
      );
    }

    const nextCode = generateRecoveryCode();
    const nextSalt = randomSalt();
    const nextHash = await hashRecoveryCode(nextCode, nextSalt);

    const { error: updateError } = await admin
      .from("recovery_codes")
      .update({
        code_hash: nextHash,
        salt: nextSalt,
        attempts: 0,
        locked_until: null,
        used_at: null,
        created_at: new Date().toISOString(),
      })
      .eq("user_id", profile.id);

    if (updateError) {
      throw new ApiError(
        500,
        "recovery_rotation_failed",
        "Mot de passe modifié, mais le nouveau code de récupération n’a pas pu être enregistré.",
      );
    }

    return ok({ recoveryCode: nextCode });
  } catch (error) {
    return errorResponse(error);
  }
});
