import type { ApiEnvelope, AuthResponseDto } from '@shared/contracts';
import { buildApiUrl } from '@/config/env';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly errors: string[];
  /** Code machine renvoyé par l'API (ex. SUPERADMIN_BOOTSTRAP_REQUIRED, RATE_LIMITED). */
  public readonly code?: string;

  constructor(message: string, status = 500, errors: string[] = [], code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.errors = errors;
    this.code = code;
  }
}

interface AuthHandlers {
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  onTokensRefreshed: (auth: AuthResponseDto) => void;
  onAuthExpired: () => void;
}

let authHandlers: AuthHandlers = {
  getAccessToken: () => null,
  getRefreshToken: () => null,
  onTokensRefreshed: () => {},
  onAuthExpired: () => {},
};

export function registerAuthHandlers(handlers: AuthHandlers): void {
  authHandlers = handlers;
}

let activeRefreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  const refreshToken = authHandlers.getRefreshToken();
  if (!refreshToken) {
    return null;
  }
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const response = await fetch(buildApiUrl('/api/auth/refresh'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        authHandlers.onAuthExpired();
        return null;
      }
      const payload = (await response.json()) as ApiEnvelope<AuthResponseDto>;
      if (!payload?.success || !payload.data?.accessToken) {
        authHandlers.onAuthExpired();
        return null;
      }
      authHandlers.onTokensRefreshed(payload.data);
      return payload.data.accessToken;
    } catch {
      authHandlers.onAuthExpired();
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

/** Télécharge un fichier protégé avec le jeton de session (pas de lien public). */
export async function apiDownload(path: string): Promise<Blob> {
  const headers = new Headers();
  const token = authHandlers.getAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(buildApiUrl(path), { headers });
  if (!response.ok) {
    let message = `Téléchargement refusé (${response.status}).`;
    try {
      const payload = (await response.json()) as { message?: string };
      if (payload?.message) message = payload.message;
    } catch {
      /* réponse non JSON */
    }
    throw new ApiClientError(message, response.status);
  }
  return response.blob();
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
  retryOn401?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, skipAuth = false, retryOn401 = true, headers: customHeaders, ...rest } = options;

  const headers = new Headers(customHeaders);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const token = authHandlers.getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const serializedBody: BodyInit | undefined =
    body === undefined
      ? undefined
      : isFormData
        ? body
        : typeof body === 'string'
          ? body
          : JSON.stringify(body);

  let response: Response;
  try {
    response = await fetch(buildApiUrl(path), {
      ...rest,
      headers,
      body: serializedBody,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Serveur injoignable';
    throw new ApiClientError(
      `Impossible de joindre l'API GameLauncher (${detail}). Vérifiez que le backend est démarré.`,
      0,
      [detail],
    );
  }

  if (
    response.status === 401 &&
    !skipAuth &&
    retryOn401 &&
    !path.includes('/api/auth/login') &&
    !path.includes('/api/auth/refresh')
  ) {
    const refreshedToken = await tryRefreshAccessToken();
    if (refreshedToken) {
      return apiRequest<T>(path, { ...options, retryOn401: false });
    }
  }

  if (response.status === 204) {
    return true as unknown as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    const text = await response.text();
    if (!response.ok) {
      throw new ApiClientError(
        text || `Erreur HTTP ${response.status}`,
        response.status,
        text ? [text] : [],
      );
    }
    return text as unknown as T;
  }

  const json = (await response.json()) as ApiEnvelope<T> | Record<string, unknown>;

  if (json && typeof json === 'object' && 'success' in json) {
    const envelope = json as ApiEnvelope<T>;
    if (!response.ok || !envelope.success) {
      const errorList = Array.isArray(envelope.errors) ? envelope.errors : [];
      const msg =
        envelope.message ||
        errorList[0] ||
        `La requête a échoué (HTTP ${response.status})`;
      const code = (json as { code?: unknown }).code;
      throw new ApiClientError(msg, response.status, errorList, typeof code === 'string' ? code : undefined);
    }
    return envelope.data;
  }

  if (!response.ok) {
    const fallbackMessage =
      typeof (json as { message?: string; title?: string }).message === 'string'
        ? (json as { message: string }).message
        : typeof (json as { title?: string }).title === 'string'
          ? (json as { title: string }).title
          : `Erreur HTTP ${response.status}`;
    throw new ApiClientError(fallbackMessage, response.status);
  }

  return json as T;
}

export const http = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  del: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE', body }),
};
