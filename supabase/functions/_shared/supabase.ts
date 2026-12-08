import {
  createClient,
  type SupabaseClient,
  type User,
} from "npm:@supabase/supabase-js@2";
import { ApiError } from "./errors.ts";

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new ApiError(
      500,
      "missing_environment",
      `Variable d'environnement manquante : ${name}.`,
    );
  }
  return value;
}

export function adminClient(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function anonClient(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function userClient(req: Request): SupabaseClient {
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    throw new ApiError(401, "missing_auth", "Authentification requise.");
  }
  return createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export interface AuthContext {
  user: User;
  client: SupabaseClient;
  admin: SupabaseClient;
}

export async function requireUser(req: Request): Promise<AuthContext> {
  const client = userClient(req);
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    throw new ApiError(401, "invalid_auth", "Session invalide ou expirée.");
  }
  return { user: data.user, client, admin: adminClient() };
}
