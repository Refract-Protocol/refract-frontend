import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("GET /api/realtime upstream failures", () => {
  beforeEach(() => {
    vi.stubEnv("FLAG_REALTIME_ORACLE", "1");
    vi.stubEnv("REFRACT_BACKEND_URL", "https://backend.example");
  });

  it("returns a machine-readable gateway error when the upstream fetch rejects", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connection refused")));
    const request = new Request("https://app.example/api/realtime", {
      headers: { authorization: "Bearer test-token" },
    });

    const response = await GET(request as never);

    expect(response.status).toBe(502);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "realtime_upstream_error" });
  });
});
