import { describe, it, expect } from "vitest";
import { maskSensitiveFields, signPayload, verifySignature, stripSecretsFromUrl } from "../../src/security";

describe("maskSensitiveFields", () => {
  it("should mask password fields", () => {
    const result = maskSensitiveFields({ password: "supersecret", name: "John" });
    expect(result).toEqual({ password: "su****et", name: "John" });
  });

  it("should handle null and primitives", () => {
    expect(maskSensitiveFields(null)).toBeNull();
    expect(maskSensitiveFields(42)).toBe(42);
    expect(maskSensitiveFields("string")).toBe("string");
  });

  it("should accept custom field patterns", () => {
    const result = maskSensitiveFields({ myKey: "sensitive-data" }, ["myKey"]);
    expect(result).toEqual({ myKey: "se****ta" });
  });
});

describe("signPayload", () => {
  it("should sign with sha256", () => {
    const sig = signPayload('{"test":true}', "secret-key", "sha256");
    expect(sig).toBeTruthy();
    expect(sig.length).toBe(64);
  });

  it("should sign with sha512", () => {
    const sig = signPayload('{"test":true}', "secret-key", "sha512");
    expect(sig.length).toBe(128);
  });
});

describe("verifySignature", () => {
  it("should verify correct signature", () => {
    const payload = '{"msg":"hello"}';
    const sig = signPayload(payload, "secret", "sha256");
    expect(verifySignature(payload, sig, "secret", "sha256")).toBe(true);
  });

  it("should reject incorrect signature", () => {
    const payload = '{"msg":"hello"}';
    const sig = signPayload(payload, "secret1", "sha256");
    expect(verifySignature(payload, sig, "secret2", "sha256")).toBe(false);
  });
});

describe("stripSecretsFromUrl", () => {
  it("should mask password in URL", () => {
    const result = stripSecretsFromUrl("https://user:pass@hooks.example.com/path");
    expect(result).not.toContain(":pass@");
    expect(result).toContain("****");
  });

  it("should handle URL without credentials", () => {
    const result = stripSecretsFromUrl("https://hooks.example.com/path");
    expect(result).toBe("https://hooks.example.com/path");
  });
});
