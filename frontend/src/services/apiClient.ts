import type { ApiErrorBody, ApiSuccessResponse, PaginationMeta } from "@/types/api";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly requestId?: string;

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    details?: unknown,
    requestId?: string,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

function getCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

let inFlightRefresh: Promise<boolean> | null = null;

async function attemptTokenRefresh(): Promise<boolean> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      const csrfToken = getCookieValue("hk_csrf");
      const res = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: {
          ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
        },
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
  skipAuthRefresh?: boolean;
  signal?: AbortSignal;
}

export async function apiRequest<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<{ data: T; meta?: PaginationMeta }> {
  const method = options.method ?? "GET";
  const isMutation = method !== "GET";
  const headers: Record<string, string> = {};

  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  if (isMutation) {
    const csrfToken = getCookieValue("hk_csrf");
    if (csrfToken) {
      headers["X-CSRF-Token"] = csrfToken;
    }
    if (options.idempotencyKey) {
      headers["Idempotency-Key"] = options.idempotencyKey;
    }
  }

  const executeFetch = async () => {
    try {
      return await fetch(path, {
        method,
        credentials: "include",
        headers,
        signal: options.signal,
        body:
          options.body === undefined
            ? undefined
            : options.body instanceof FormData
              ? options.body
              : JSON.stringify(options.body),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      throw new ApiClientError(
        "Unable to reach the server. Please check that the backend is running.",
        0,
        "NETWORK_ERROR",
      );
    }
  };

  let response = await executeFetch();

  if (
    response.status === 401 &&
    !options.skipAuthRefresh &&
    !path.startsWith("/api/v1/auth/login") &&
    !path.startsWith("/api/v1/auth/refresh")
  ) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      // Refresh rotated CSRF cookie, so re-read before retrying mutation
      if (isMutation) {
        const nextCsrf = getCookieValue("hk_csrf");
        if (nextCsrf) headers["X-CSRF-Token"] = nextCsrf;
      }
      response = await executeFetch();
    }
  }

  if (response.status === 204) {
    return { data: undefined as T };
  }

  const contentType = response.headers.get("content-type") ?? "";
  const rawText = await response.text();
  if (!contentType.includes("application/json")) {
    if (!response.ok) {
      const msg =
        response.status >= 500
          ? `Server error (${response.status}). Please verify the backend API is running on the configured port.`
          : `Request failed with status ${response.status}`;
      throw new ApiClientError(msg, response.status, "HTTP_ERROR");
    }
    return { data: undefined as T };
  }

  let payload: ApiSuccessResponse<T> | ApiErrorBody;
  try {
    payload = JSON.parse(rawText) as ApiSuccessResponse<T> | ApiErrorBody;
  } catch {
    throw new ApiClientError(
      `Invalid JSON response from server (HTTP ${response.status}).`,
      response.status,
      "INVALID_JSON",
    );
  }

  if (!response.ok || !payload.success) {
    const err = "error" in payload ? payload.error : undefined;
    throw new ApiClientError(
      err?.message ?? `Request failed (${response.status})`,
      response.status,
      err?.code ?? "API_ERROR",
      err?.details,
      err?.requestId,
    );
  }

  return {
    data: payload.data,
    meta: payload.meta,
  };
}
