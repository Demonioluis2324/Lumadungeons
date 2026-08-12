import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../app";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = await new Promise<Server>((resolve) => {
    const listener = app.listen(0, () => resolve(listener));
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("expected the test server to listen on a TCP port");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe("GET /api/healthz", () => {
  it("responds with an ok status as JSON", async () => {
    const response = await fetch(`${baseUrl}/api/healthz`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });

  it("is not mounted outside the /api prefix", async () => {
    const response = await fetch(`${baseUrl}/healthz`);

    expect(response.status).toBe(404);
  });

  it("rejects non-GET methods", async () => {
    const response = await fetch(`${baseUrl}/api/healthz`, { method: "POST" });

    expect(response.status).toBe(404);
  });

  it("returns 404 for unknown api routes", async () => {
    const response = await fetch(`${baseUrl}/api/does-not-exist`);

    expect(response.status).toBe(404);
  });

  it("sends permissive CORS headers", async () => {
    const response = await fetch(`${baseUrl}/api/healthz`, {
      headers: { origin: "https://example.test" },
    });

    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });
});
