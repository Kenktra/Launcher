import { ApiError } from "./errors.ts";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-app-version",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function ok(data: unknown, status = 200): Response {
  return json({ ok: true, data }, status);
}

export function fail(status: number, code: string, message: string): Response {
  return json({ ok: false, error: { code, message } }, status);
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return fail(error.status, error.code, error.message);
  }

  const message = error instanceof Error ? error.message : String(error);
  // Never log tokens, passwords or request bodies.
  console.error(`[gamelauncher] unhandled error: ${message}`);
  return fail(500, "internal_error", "Erreur interne du serveur.");
}

export function handleOptions(req: Request): Response | null {
  if (req.method !== "OPTIONS") return null;
  return new Response("ok", { headers: CORS_HEADERS });
}

export function requireMethod(req: Request, method: string): void {
  if (req.method !== method) {
    throw new ApiError(405, "method_not_allowed", "Méthode non autorisée.");
  }
}

export async function readJson<T = Record<string, unknown>>(
  req: Request,
): Promise<T> {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
    throw new ApiError(
      413,
      "payload_too_large",
      "Corps de requête trop volumineux.",
    );
  }

  try {
    return (await req.json()) as T;
  } catch {
    throw new ApiError(400, "invalid_json", "Corps JSON invalide.");
  }
}

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 80);
  }
  return (
    req.headers.get("cf-connecting-ip")?.trim().slice(0, 80) ||
    req.headers.get("x-real-ip")?.trim().slice(0, 80) ||
    "unknown"
  );
}

export function parseSince(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "invalid_since", "Paramètre since invalide.");
  }
  return date.toISOString();
}
