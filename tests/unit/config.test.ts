import { describe, it, expect } from "vitest";
import { validateConfig, DEFAULTS } from "../../src/config";

describe("validateConfig", () => {
  it("should return defaults merged with provided config", () => {
    const config = validateConfig({ url: "https://hooks.example.com/webhook" });
    expect(config.url).toBe("https://hooks.example.com/webhook");
    expect(config.method).toBe("POST");
    expect(config.retry.maxRetries).toBe(3);
  });

  it("should reject missing URL", () => {
    expect(() => validateConfig({})).toThrow("URL is required");
  });

  it("should reject invalid URL scheme", () => {
    expect(() => validateConfig({ url: "ftp://bad.com" })).toThrow("must start with http");
  });

  it("should reject timeoutMs < 100", () => {
    expect(() => validateConfig({ url: "https://example.com", timeoutMs: 50 })).toThrow(">= 100");
  });

  it("should reject negative maxRetries", () => {
    expect(() => validateConfig({ url: "https://example.com", retry: { ...DEFAULTS.retry, maxRetries: -1 } })).toThrow(">= 0");
  });

  it("should reject workerCount < 1", () => {
    expect(() => validateConfig({ url: "https://example.com", workerCount: 0 })).toThrow(">= 1");
  });
});
