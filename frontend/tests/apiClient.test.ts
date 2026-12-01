import test from "node:test";
import assert from "node:assert/strict";
import { ApiClientError, apiRequest } from "../src/services/apiClient.ts";

test("ApiClientError preserves status, code, details, and requestId", () => {
  const err = new ApiClientError("Denied", 403, "FORBIDDEN", { reason: "rbac" }, "req-1");
  assert.equal(err.name, "ApiClientError");
  assert.equal(err.status, 403);
  assert.equal(err.code, "FORBIDDEN");
  assert.deepEqual(err.details, { reason: "rbac" });
  assert.equal(err.requestId, "req-1");
});

test("apiRequest attaches CSRF & Idempotency-Key and retries once after 401 refresh", async () => {
  const origDocument = globalThis.document;
  const origFetch = globalThis.fetch;

  let cookieJar = "hk_csrf=csrf_token_1";
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      get cookie() {
        return cookieJar;
      },
    },
  });

  const calls: Array<{ url: string; csrf?: string; idem?: string }> = [];
  let attempt = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({
      url,
      csrf: headers["X-CSRF-Token"],
      idem: headers["Idempotency-Key"],
    });

    if (url === "/api/v1/auth/refresh") {
      cookieJar = "hk_csrf=csrf_token_2";
      return new Response(JSON.stringify({ success: true, data: {} }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    attempt += 1;
    if (attempt === 1) {
      return new Response(
        JSON.stringify({ success: false, error: { code: "UNAUTHORIZED", message: "Expired" } }),
        { status: 401, headers: { "content-type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const res = await apiRequest<{ ok: boolean }>("/api/v1/sales", {
      method: "POST",
      body: { test: 1 },
      idempotencyKey: "idem-key-1234",
    });

    assert.deepEqual(res.data, { ok: true });
    assert.equal(calls.length, 3);
    assert.equal(calls[0]?.csrf, "csrf_token_1");
    assert.equal(calls[0]?.idem, "idem-key-1234");
    assert.equal(calls[1]?.url, "/api/v1/auth/refresh");
    assert.equal(calls[2]?.csrf, "csrf_token_2");
  } finally {
    globalThis.fetch = origFetch;
    if (origDocument === undefined) {
      delete (globalThis as { document?: Document }).document;
    } else {
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: origDocument,
      });
    }
  }
});
