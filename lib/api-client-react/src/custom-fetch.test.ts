import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  ResponseParseError,
  customFetch,
  setAuthTokenGetter,
  setBaseUrl,
} from "./custom-fetch";

type FetchMock = ReturnType<typeof vi.fn<typeof fetch>>;

function mockFetch(response: Response): FetchMock {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function lastRequest(fetchMock: FetchMock) {
  const call = fetchMock.mock.calls.at(-1);
  if (!call) throw new Error("fetch was not called");
  const [input, init] = call;
  return { input, init: init as RequestInit & { headers: Headers } };
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

afterEach(() => {
  setBaseUrl(null);
  setAuthTokenGetter(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("customFetch success bodies", () => {
  it("parses JSON responses", async () => {
    mockFetch(jsonResponse({ status: "ok" }));

    await expect(customFetch("/api/healthz")).resolves.toEqual({
      status: "ok",
    });
  });

  it("returns null for an empty JSON body", async () => {
    mockFetch(
      new Response("", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    await expect(customFetch("/api/healthz")).resolves.toBeNull();
  });

  it("strips a byte order mark before parsing JSON", async () => {
    mockFetch(
      new Response(`\uFEFF{"a":1}`, {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    await expect(customFetch("/api/thing")).resolves.toEqual({ a: 1 });
  });

  it("returns text for text media types", async () => {
    mockFetch(
      new Response("plain", {
        status: 200,
        headers: { "content-type": "text/plain" },
      }),
    );

    await expect(customFetch("/api/text")).resolves.toBe("plain");
  });

  it("returns null for an empty text body", async () => {
    mockFetch(
      new Response("", {
        status: 200,
        headers: { "content-type": "text/plain" },
      }),
    );

    await expect(customFetch("/api/text")).resolves.toBeNull();
  });

  it("returns a blob for binary media types", async () => {
    mockFetch(
      new Response("binary", {
        status: 200,
        headers: { "content-type": "application/octet-stream" },
      }),
    );

    const result = await customFetch<Blob>("/api/file");

    expect(result).toBeInstanceOf(Blob);
  });

  it("honours an explicit responseType over the content type", async () => {
    mockFetch(jsonResponse({ a: 1 }));

    await expect(customFetch("/api/thing", { responseType: "text" })).resolves.toBe(
      '{"a":1}',
    );
  });

  it("returns null without reading the body for no-content statuses", async () => {
    mockFetch(new Response(null, { status: 204 }));

    await expect(customFetch("/api/thing")).resolves.toBeNull();
  });

  it("returns null for HEAD requests", async () => {
    mockFetch(jsonResponse({ a: 1 }));

    await expect(customFetch("/api/thing", { method: "head" })).resolves.toBeNull();
  });

  it("returns null when content-length is zero", async () => {
    mockFetch(
      new Response("", {
        status: 200,
        headers: { "content-type": "application/json", "content-length": "0" },
      }),
    );

    await expect(customFetch("/api/thing")).resolves.toBeNull();
  });

  it("throws ResponseParseError for malformed JSON", async () => {
    mockFetch(
      new Response("{not json", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const error = await customFetch("/api/thing").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ResponseParseError);
    const parseError = error as ResponseParseError;
    expect(parseError.name).toBe("ResponseParseError");
    expect(parseError.status).toBe(200);
    expect(parseError.rawBody).toBe("{not json");
    expect(parseError.method).toBe("GET");
    expect(parseError.url).toBe("/api/thing");
    expect(parseError.message).toContain("as JSON");
  });

  it("rejects blob responses when the runtime lacks Response#blob", async () => {
    const response = new Response("binary", {
      status: 200,
      headers: { "content-type": "application/octet-stream" },
    });
    Object.defineProperty(response, "blob", { value: undefined });
    mockFetch(response);

    await expect(customFetch("/api/file")).rejects.toBeInstanceOf(TypeError);
  });
});

describe("customFetch requests", () => {
  it("rejects GET requests carrying a body", async () => {
    const fetchMock = mockFetch(jsonResponse({}));

    await expect(customFetch("/api/thing", { body: "{}" })).rejects.toThrow(
      /GET requests cannot have a body/,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("infers a JSON content type for JSON-looking string bodies", async () => {
    const fetchMock = mockFetch(jsonResponse({}));

    await customFetch("/api/thing", { method: "POST", body: '{"a":1}' });

    expect(lastRequest(fetchMock).init.headers.get("content-type")).toBe(
      "application/json",
    );
  });

  it("keeps an explicit content type for JSON-looking bodies", async () => {
    const fetchMock = mockFetch(jsonResponse({}));

    await customFetch("/api/thing", {
      method: "POST",
      body: '{"a":1}',
      headers: { "content-type": "application/merge-patch+json" },
    });

    expect(lastRequest(fetchMock).init.headers.get("content-type")).toBe(
      "application/merge-patch+json",
    );
  });

  it("does not infer a content type for non-JSON string bodies", async () => {
    const fetchMock = mockFetch(jsonResponse({}));

    await customFetch("/api/thing", { method: "POST", body: "a=1" });

    expect(lastRequest(fetchMock).init.headers.has("content-type")).toBe(false);
  });

  it("sets a JSON accept header when responseType is json", async () => {
    const fetchMock = mockFetch(jsonResponse({}));

    await customFetch("/api/thing", { responseType: "json" });

    expect(lastRequest(fetchMock).init.headers.get("accept")).toBe(
      "application/json, application/problem+json",
    );
  });

  it("uppercases the method and merges Request headers with option headers", async () => {
    const fetchMock = mockFetch(jsonResponse({}));

    await customFetch(
      new Request("https://example.test/api/thing", {
        headers: { "x-from-request": "1", "x-shared": "request" },
      }),
      { method: "post", headers: { "x-shared": "options" } },
    );

    const { init } = lastRequest(fetchMock);
    expect(init.method).toBe("POST");
    expect(init.headers.get("x-from-request")).toBe("1");
    expect(init.headers.get("x-shared")).toBe("options");
  });
});

describe("setBaseUrl", () => {
  it("prepends the base url to relative string paths", async () => {
    const fetchMock = mockFetch(jsonResponse({}));
    setBaseUrl("https://api.example.test/");

    await customFetch("/api/thing");

    expect(lastRequest(fetchMock).input).toBe("https://api.example.test/api/thing");
  });

  it("leaves absolute urls untouched", async () => {
    const fetchMock = mockFetch(jsonResponse({}));
    setBaseUrl("https://api.example.test");

    await customFetch("https://other.example.test/api/thing");

    expect(lastRequest(fetchMock).input).toBe("https://other.example.test/api/thing");
  });

  it("leaves absolute URL objects untouched", async () => {
    const fetchMock = mockFetch(jsonResponse({}));
    setBaseUrl("https://api.example.test");
    const url = new URL("https://other.example.test/api/thing");

    await customFetch(url);

    expect(lastRequest(fetchMock).input).toBe(url);
  });

  it("can be cleared", async () => {
    const fetchMock = mockFetch(jsonResponse({}));
    setBaseUrl("https://api.example.test");
    setBaseUrl(null);

    await customFetch("/api/thing");

    expect(lastRequest(fetchMock).input).toBe("/api/thing");
  });
});

describe("setAuthTokenGetter", () => {
  it("attaches a bearer token from the getter", async () => {
    const fetchMock = mockFetch(jsonResponse({}));
    setAuthTokenGetter(async () => "token-123");

    await customFetch("/api/thing");

    expect(lastRequest(fetchMock).init.headers.get("authorization")).toBe(
      "Bearer token-123",
    );
  });

  it("does not override an explicit authorization header", async () => {
    const fetchMock = mockFetch(jsonResponse({}));
    setAuthTokenGetter(() => "token-123");

    await customFetch("/api/thing", { headers: { authorization: "Basic abc" } });

    expect(lastRequest(fetchMock).init.headers.get("authorization")).toBe(
      "Basic abc",
    );
  });

  it("omits the header when the getter returns null", async () => {
    const fetchMock = mockFetch(jsonResponse({}));
    setAuthTokenGetter(() => null);

    await customFetch("/api/thing");

    expect(lastRequest(fetchMock).init.headers.has("authorization")).toBe(false);
  });
});

describe("ApiError", () => {
  it("exposes response metadata and parsed JSON error data", async () => {
    mockFetch(
      jsonResponse(
        { title: "Bad Request", detail: "name is required" },
        {
          status: 400,
          statusText: "Bad Request",
          headers: { "content-type": "application/problem+json" },
        },
      ),
    );

    const error = (await customFetch("/api/thing", {
      method: "POST",
    }).catch((e: unknown) => e)) as ApiError<{ title: string }>;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.name).toBe("ApiError");
    expect(error.status).toBe(400);
    expect(error.method).toBe("POST");
    expect(error.url).toBe("/api/thing");
    expect(error.data).toEqual({ title: "Bad Request", detail: "name is required" });
    expect(error.message).toBe(
      "HTTP 400 Bad Request: Bad Request — name is required",
    );
  });

  it.each([
    [{ detail: "boom" }, "HTTP 500 : boom"],
    [{ message: "boom" }, "HTTP 500 : boom"],
    [{ error_description: "boom" }, "HTTP 500 : boom"],
    [{ error: "boom" }, "HTTP 500 : boom"],
    [{ title: "boom" }, "HTTP 500 : boom"],
    [{ unrelated: "boom" }, "HTTP 500 "],
    [{ detail: "   " }, "HTTP 500 "],
  ])("builds the message from %j", async (body, expected) => {
    mockFetch(
      jsonResponse(body, {
        status: 500,
        statusText: "",
        headers: { "content-type": "application/json" },
      }),
    );

    const error = (await customFetch("/api/thing").catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.message).toBe(expected);
  });

  it("truncates long text error bodies", async () => {
    mockFetch(
      new Response("x".repeat(400), {
        status: 500,
        statusText: "Server Error",
        headers: { "content-type": "text/plain" },
      }),
    );

    const error = (await customFetch("/api/thing").catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.data).toBe("x".repeat(400));
    expect(error.message).toHaveLength("HTTP 500 Server Error: ".length + 300);
    expect(error.message.endsWith("…")).toBe(true);
  });

  it("parses JSON-looking error bodies sent with a text content type", async () => {
    mockFetch(
      new Response('{"detail":"boom"}', {
        status: 422,
        statusText: "Unprocessable Entity",
        headers: { "content-type": "text/plain" },
      }),
    );

    const error = (await customFetch("/api/thing").catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.data).toEqual({ detail: "boom" });
  });

  it("falls back to raw text when a JSON error body is malformed", async () => {
    mockFetch(
      new Response("{not json", {
        status: 500,
        statusText: "Server Error",
        headers: { "content-type": "application/json" },
      }),
    );

    const error = (await customFetch("/api/thing").catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.data).toBe("{not json");
  });

  it("returns a blob for binary error bodies", async () => {
    mockFetch(
      new Response("binary", {
        status: 500,
        statusText: "Server Error",
        headers: { "content-type": "application/octet-stream" },
      }),
    );

    const error = (await customFetch("/api/thing").catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.data).toBeInstanceOf(Blob);
  });

  it("has null data when the error response has no body", async () => {
    mockFetch(new Response(null, { status: 304, statusText: "Not Modified" }));

    const error = (await customFetch("/api/thing").catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.data).toBeNull();
    expect(error.message).toBe("HTTP 304 Not Modified");
  });

  it("has null data when the error body is blank", async () => {
    mockFetch(
      new Response("   ", {
        status: 500,
        statusText: "Server Error",
        headers: { "content-type": "text/plain" },
      }),
    );

    const error = (await customFetch("/api/thing").catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.data).toBeNull();
    expect(error.message).toBe("HTTP 500 Server Error");
  });
});
