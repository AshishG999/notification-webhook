import { describe, it, expect } from "vitest";
import { buildAuthHeaders } from "../../src/auth";

describe("buildAuthHeaders", () => {
  it("should add Bearer token header", () => {
    const headers = buildAuthHeaders({ type: "bearer", bearerToken: "my-token" });
    expect(headers["Authorization"]).toBe("Bearer my-token");
  });

  it("should throw for missing bearer token", () => {
    expect(() => buildAuthHeaders({ type: "bearer" })).toThrow("token");
  });

  it("should add API key with default header name", () => {
    const headers = buildAuthHeaders({ type: "api-key", apiKey: "key123" });
    expect(headers["X-API-Key"]).toBe("key123");
  });

  it("should add API key with custom header name", () => {
    const headers = buildAuthHeaders({ type: "api-key", apiKey: "key123", apiKeyHeader: "X-Custom-Key" });
    expect(headers["X-Custom-Key"]).toBe("key123");
  });

  it("should add Basic auth header", () => {
    const headers = buildAuthHeaders({ type: "basic", username: "admin", password: "pass" });
    expect(headers["Authorization"]).toContain("Basic ");
  });

  it("should throw for missing credentials", () => {
    expect(() => buildAuthHeaders({ type: "basic", username: "admin" })).toThrow("password");
  });

  it("should return no auth headers for none type", () => {
    const headers = buildAuthHeaders({ type: "none" });
    expect(Object.keys(headers)).toHaveLength(0);
  });

  it("should merge custom headers", () => {
    const headers = buildAuthHeaders({
      type: "none",
      customHeaders: { "X-Custom": "value1", "X-Debug": "true" },
    });
    expect(headers["X-Custom"]).toBe("value1");
    expect(headers["X-Debug"]).toBe("true");
  });
});
